import { Injectable } from '@nestjs/common';
import { env } from './env';
import { PrismaService, type Tx } from './prisma.service';

/** Column encryption via PostgreSQL pgcrypto (pgp_sym_encrypt, ASCII-armored into text columns). */
@Injectable()
export class PgCryptoService {
  constructor(private readonly prisma: PrismaService) {}

  /** NULL in → NULL out (pgcrypto functions are strict), so optional columns stay NULL. */
  async encrypt<T extends string | null>(values: T[], db: Tx | PrismaService = this.prisma): Promise<T[]> {
    if (!values.length) return [];
    const rows = await db.$queryRaw<{ v: T }[]>`
      SELECT armor(pgp_sym_encrypt(t.x, ${env.pgcryptoKey})) AS v
      FROM unnest(${values}::text[]) WITH ORDINALITY AS t(x, i) ORDER BY t.i`;
    return rows.map((r) => r.v);
  }

  async decrypt<T extends string | null>(values: T[], db: Tx | PrismaService = this.prisma): Promise<T[]> {
    if (!values.length) return [];
    const rows = await db.$queryRaw<{ v: T }[]>`
      SELECT pgp_sym_decrypt(dearmor(t.x), ${env.pgcryptoKey}) AS v
      FROM unnest(${values}::text[]) WITH ORDINALITY AS t(x, i) ORDER BY t.i`;
    return rows.map((r) => r.v);
  }
}
