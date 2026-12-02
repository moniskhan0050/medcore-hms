import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { HttpStatus, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, extname, resolve } from 'node:path';
import { AppException } from './app-exception';
import { env } from './env';
import type { CleanFile } from './file-validation';

const KEY_RE = /^[a-z0-9]+\/(attachments|signatures|lab-reports|prescriptions)\/[a-z0-9-]+\.(pdf|png|jpg|webp)$/i;
const CONTENT_TYPES: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
};
export type StorageCategory = 'attachments' | 'signatures' | 'lab-reports' | 'prescriptions';

/** S3 when S3_BUCKET is set, otherwise the local UPLOAD_DIR. Keys are always `<hospitalId>/<category>/<uuid>.<ext>`. */
@Injectable()
export class StorageService {
  private readonly s3 = env.storage.s3Bucket
    ? new S3Client({ region: env.storage.s3Region, endpoint: env.storage.s3Endpoint, forcePathStyle: !!env.storage.s3Endpoint })
    : null;
  private readonly root = resolve(env.storage.uploadDir);

  async put(hospitalId: string, category: StorageCategory, file: Pick<CleanFile, 'buffer' | 'ext' | 'contentType'>) {
    const key = `${hospitalId}/${category}/${randomUUID()}${file.ext}`;
    if (this.s3) {
      await this.s3.send(
        new PutObjectCommand({ Bucket: env.storage.s3Bucket, Key: key, Body: file.buffer, ContentType: file.contentType, ServerSideEncryption: 'AES256' }),
      );
    } else {
      const path = this.localPath(key);
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, file.buffer);
    }
    return this.urlFor(key);
  }

  async get(key: string): Promise<{ body: Buffer; contentType: string }> {
    this.assertKey(key);
    const contentType = CONTENT_TYPES[extname(key).toLowerCase()] ?? 'application/octet-stream';
    try {
      if (this.s3) {
        const out = await this.s3.send(new GetObjectCommand({ Bucket: env.storage.s3Bucket, Key: key }));
        return { body: Buffer.from(await out.Body!.transformToByteArray()), contentType };
      }
      return { body: await readFile(this.localPath(key)), contentType };
    } catch {
      throw new AppException('NOT_FOUND', 'File not found', HttpStatus.NOT_FOUND);
    }
  }

  urlFor(key: string) {
    return `/api/files/${key}`;
  }

  keyFromUrl(url: string): string {
    const key = url.replace(/^\/api\/files\//, '');
    this.assertKey(key);
    return key;
  }

  private assertKey(key: string) {
    if (!KEY_RE.test(key) || key.includes('..')) throw new AppException('NOT_FOUND', 'File not found', HttpStatus.NOT_FOUND);
  }

  private localPath(key: string) {
    const p = resolve(this.root, key);
    if (!p.startsWith(this.root)) throw new AppException('FORBIDDEN', 'Invalid path', HttpStatus.FORBIDDEN);
    return p;
  }
}
