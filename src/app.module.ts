import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { CommonModule } from './common/index.js';
import { ConfigurationModule } from './configuration/configuration.module.js';
import { HealthModule } from './health/health.module.js';
import { SharedKernelModule } from './shared-kernel/shared-kernel.module.js';
import { PaymentsModule } from './payments/index.js';
import { GatewayModule } from './gateway/index.js';
import { DatabaseModule } from './database/index.js';

@Module({
  imports: [
    CommonModule,
    ConfigurationModule,
    HealthModule,
    SharedKernelModule,
    PaymentsModule,
    GatewayModule,
    DatabaseModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
