import { Module } from '@nestjs/common';
import { TerminusModule } from '@nestjs/terminus';
import { HealthController } from './health.controller.js';

@Module({
  imports: [TerminusModule],
  exports: [],
  providers: [],
  controllers: [HealthController],
})
export class HealthModule {}
