import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PdfService } from './pdf.service';
import { PgCryptoService } from './pgcrypto.service';
import { PrismaService } from './prisma.service';
import { QueueService } from './queue.service';
import { RedisService } from './redis.service';
import { StorageService } from './storage.service';
import { RedisThrottlerStorage } from './throttler-storage';

/** Infrastructure shared by every feature module (no feature dependencies → no cycles). */
@Global()
@Module({
  imports: [JwtModule.register({})],
  providers: [PrismaService, RedisService, QueueService, StorageService, PgCryptoService, PdfService, RedisThrottlerStorage],
  exports: [JwtModule, PrismaService, RedisService, QueueService, StorageService, PgCryptoService, PdfService, RedisThrottlerStorage],
})
export class CoreModule {}
