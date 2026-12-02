import { Module } from '@nestjs/common';
import { AnalyticsController, SearchController } from './analytics.controller';
import { AnalyticsService } from './analytics.service';

@Module({
  controllers: [AnalyticsController, SearchController],
  providers: [AnalyticsService],
})
export class AnalyticsModule {}
