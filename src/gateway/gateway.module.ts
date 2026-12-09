import { Module } from '@nestjs/common';
import { PAYMENT_GATEWAY } from './application/ports/payment-gateway.port.js';
import { FakePaymentGateway } from './infrastructure/adapters/fake-payment-gateway.adapter.js';
import { ConfigService } from '@nestjs/config';
import { PROVIDER } from '../configuration/validation/schemas/index.js';
import type { Env } from '../configuration/validation/getValidationSchemas.helper.js';
import { PAYMENT_PROVIDER } from '../payments/domain/types/payment-provider.type.js';

@Module({
  providers: [
    {
      provide: PAYMENT_GATEWAY,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => {
        const provider = config.get(PROVIDER, { infer: true });

        switch (provider) {
          case PAYMENT_PROVIDER.FAKE:
            return new FakePaymentGateway(config);
          case PAYMENT_PROVIDER.STRIPE:
            throw new Error('Stripe gateway not implemented yet');
          default:
            return new FakePaymentGateway(config);
        }
      },
    },
  ],
  exports: [PAYMENT_GATEWAY],
})
export class GatewayModule {}
