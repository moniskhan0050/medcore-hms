import { Controller, Get, MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ApiTags } from '@nestjs/swagger';
import { SkipThrottle, ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { SentryModule } from '@sentry/nestjs/setup';
import { AuditInterceptor } from './common/audit.interceptor';
import { CoreModule } from './common/core.module';
import { Public } from './common/decorators';
import { env } from './common/env';
import { HttpExceptionFilter } from './common/http-exception.filter';
import { JwtAuthGuard } from './common/jwt-auth.guard';
import { PrismaService } from './common/prisma.service';
import { RequestLoggerMiddleware } from './common/request-logger.middleware';
import { ResponseInterceptor } from './common/response.interceptor';
import { RolesGuard } from './common/roles.guard';
import { TenantGuard } from './common/tenant.guard';
import { RedisThrottlerStorage } from './common/throttler-storage';
import { AnalyticsModule } from './modules/analytics/analytics.module';
import { AppointmentsModule } from './modules/appointments/appointments.module';
import { AuthModule } from './modules/auth/auth.module';
import { BillingModule } from './modules/billing/billing.module';
import { EmrModule } from './modules/emr/emr.module';
import { FilesModule } from './modules/files/files.module';
import { HospitalsModule } from './modules/hospitals/hospitals.module';
import { WorkerModule } from './modules/jobs/worker.module';
import { LabModule } from './modules/lab/lab.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { PharmacyModule } from './modules/pharmacy/pharmacy.module';
import { PrescriptionsModule } from './modules/prescriptions/prescriptions.module';
import { UsersModule } from './modules/users/users.module';

@ApiTags('Health')
@Controller('health')
class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Public()
  @SkipThrottle()
  @Get()
  async health() {
    await this.prisma.$queryRaw`SELECT 1`;
    return { status: 'ok', time: new Date().toISOString() };
  }
}

@Module({
  imports: [
    SentryModule.forRoot(),
    CoreModule,
    ThrottlerModule.forRootAsync({
      inject: [RedisThrottlerStorage],
      useFactory: (storage: RedisThrottlerStorage) => ({
        throttlers: [{ name: 'default', ttl: env.throttle.apiTtlMs, limit: env.throttle.apiLimit }],
        storage,
      }),
    }),
    AuthModule,
    NotificationsModule,
    HospitalsModule,
    UsersModule,
    AppointmentsModule,
    EmrModule,
    PrescriptionsModule,
    LabModule,
    PharmacyModule,
    BillingModule,
    AnalyticsModule,
    FilesModule,
    WorkerModule,
  ],
  controllers: [HealthController],
  providers: [
    // Order matters: rate limit → authenticate → pin tenant → authorise role.
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: TenantGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    // Response envelope is outermost so the audit interceptor sees raw handler output.
    { provide: APP_INTERCEPTOR, useClass: ResponseInterceptor },
    { provide: APP_INTERCEPTOR, useClass: AuditInterceptor },
    { provide: APP_FILTER, useClass: HttpExceptionFilter },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(RequestLoggerMiddleware).forRoutes('*');
  }
}
