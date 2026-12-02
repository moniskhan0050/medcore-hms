import { HttpStatus } from '@nestjs/common';
import sharp from 'sharp';
import { AppException } from './app-exception';

export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;
export const multerOptions = { limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 } };

type Kind = 'pdf' | 'png' | 'jpeg' | 'webp' | 'svg';
const BY_EXT: Record<string, { kind: Kind; mimes: string[] }> = {
  '.pdf': { kind: 'pdf', mimes: ['application/pdf'] },
  '.png': { kind: 'png', mimes: ['image/png'] },
  '.jpg': { kind: 'jpeg', mimes: ['image/jpeg'] },
  '.jpeg': { kind: 'jpeg', mimes: ['image/jpeg'] },
  '.webp': { kind: 'webp', mimes: ['image/webp'] },
  '.svg': { kind: 'svg', mimes: ['image/svg+xml'] },
};

const DANGEROUS_EXT = new Set([
  'exe', 'dll', 'bat', 'cmd', 'com', 'msi', 'scr', 'ps1', 'vbs', 'js', 'mjs', 'jar', 'sh', 'bin', 'apk', 'app', 'php', 'py', 'html', 'htm',
]);

function magicMatches(kind: Kind, b: Buffer): boolean {
  switch (kind) {
    case 'pdf':
      return b.subarray(0, 5).toString('latin1') === '%PDF-';
    case 'png':
      return b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    case 'jpeg':
      return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
    case 'webp':
      return b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP';
    case 'svg':
      return /<svg[\s>]/i.test(b.subarray(0, 4096).toString('utf8'));
  }
}

function looksExecutable(b: Buffer): boolean {
  const h = b.subarray(0, 4);
  return (
    h.subarray(0, 2).toString('latin1') === 'MZ' || // PE / DOS
    h.equals(Buffer.from([0x7f, 0x45, 0x4c, 0x46])) || // ELF
    h.subarray(0, 2).toString('latin1') === '#!' || // script shebang
    [0xfeedface, 0xfeedfacf, 0xcefaedfe, 0xcffaedfe, 0xcafebabe].includes(h.readUInt32BE(0)) // Mach-O / Java
  );
}

const reject = (message: string) => new AppException('FILE_REJECTED', message, HttpStatus.BAD_REQUEST);

export interface CleanFile {
  buffer: Buffer;
  ext: string;
  contentType: string;
}

/**
 * Validates extension + MIME + magic bytes, blocks executables and double extensions, and
 * re-encodes images through sharp (strips metadata; SVG is rasterised to PNG so no script survives).
 */
export async function validateUpload(file: Express.Multer.File | undefined, allowedExts: string[]): Promise<CleanFile> {
  if (!file) throw reject('A file is required');
  if (file.size > MAX_UPLOAD_BYTES) throw reject('File exceeds 20MB limit');
  const name = file.originalname.toLowerCase();
  const parts = name.split('.');
  if (parts.length < 2) throw reject('File must have an extension');
  if (parts.slice(1).some((p) => DANGEROUS_EXT.has(p))) throw reject('Executable or script files are not allowed');
  const ext = `.${parts[parts.length - 1]}`;
  const spec = BY_EXT[ext];
  if (!spec || !allowedExts.includes(ext)) throw reject(`Allowed file types: ${allowedExts.join(', ')}`);
  if (!spec.mimes.includes(file.mimetype)) throw reject('File MIME type does not match its extension');
  if (looksExecutable(file.buffer)) throw reject('Executable content detected');
  if (!magicMatches(spec.kind, file.buffer)) throw reject('File content does not match its type');

  if (spec.kind === 'pdf') {
    if (/\/(JavaScript|JS|Launch|EmbeddedFile)\b/.test(file.buffer.toString('latin1'))) throw reject('PDF contains active content');
    return { buffer: file.buffer, ext: '.pdf', contentType: 'application/pdf' };
  }
  try {
    const img = sharp(file.buffer, { limitInputPixels: 50_000_000 }).rotate();
    if (spec.kind === 'svg' || spec.kind === 'png') return { buffer: await img.png().toBuffer(), ext: '.png', contentType: 'image/png' };
    if (spec.kind === 'webp') return { buffer: await img.webp().toBuffer(), ext: '.webp', contentType: 'image/webp' };
    return { buffer: await img.jpeg({ quality: 90 }).toBuffer(), ext: '.jpg', contentType: 'image/jpeg' };
  } catch {
    throw reject('Image could not be processed');
  }
}
