import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { ConfigurationModule } from './configuration/configuration.module.js';
import { HealthModule } from './health/health.module.js';

@Module({
  imports: [ConfigurationModule, HealthModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
