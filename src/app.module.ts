import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { CommonModule } from './common/index.js';
import { ConfigurationModule } from './configuration/configuration.module.js';
import { HealthModule } from './health/health.module.js';
import { SharedKernelModule } from './shared-kernel/shared-kernel.module.js';
import { PaymentsModule } from './payments/payments.module.js';
import { GatewayModule } from './gateway/gateway.module.js';

@Module({
  imports: [
    CommonModule,
    ConfigurationModule,
    HealthModule,
    SharedKernelModule,
    PaymentsModule,
    GatewayModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
