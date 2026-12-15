import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PAYMENT_GATEWAY } from './application/ports/payment-gateway.port.js';
import { FakePaymentGateway } from './infrastructure/adapters/fake-payment-gateway.adapter.js';
import {
  type FakeGatewayConfig,
  getFakeGatewayConfig,
  PROVIDER,
} from '../configuration/validation/schemas/index.js';
import {
  type Env,
  getValidationSchemas,
} from '../configuration/validation/getValidationSchemas.helper.js';
import { PAYMENT_PROVIDER } from '../shared-kernel/domain/types/payment-provider.type.js';
import { UuidV7IdGenerator } from '../shared-kernel/infrastructure/adapters/uuid-v7-id-generator.adapter.js';
import { PROVIDER_REF_ID_GENERATOR } from './application/ports/id-generator.port.js';
import { ProviderRefId } from './domain/provider-ref-id.type.js';

export const FAKE_GATEWAY_CONFIG = Symbol('FAKE_GATEWAY_CONFIG');

@Module({
  providers: [
    {
      provide: PROVIDER_REF_ID_GENERATOR,
      useClass: UuidV7IdGenerator,
    },
    {
      provide: FAKE_GATEWAY_CONFIG,
      useFactory: (): FakeGatewayConfig | undefined =>
        getFakeGatewayConfig(getValidationSchemas().parse(process.env)),
    },
    {
      provide: PAYMENT_GATEWAY,
      inject: [ConfigService, FAKE_GATEWAY_CONFIG],
      useFactory: (
        config: ConfigService<Env, true>,
        fakeConfig: FakeGatewayConfig | undefined,
      ) => {
        const provider = config.get(PROVIDER, { infer: true });

        switch (provider) {
          case PAYMENT_PROVIDER.FAKE:
            if (!fakeConfig) {
              throw new Error(
                'The fake gateway configuration is not available.',
              );
            }
            return new FakePaymentGateway(
              fakeConfig,
              new UuidV7IdGenerator<ProviderRefId>(),
            );
          case PAYMENT_PROVIDER.STRIPE:
            throw new Error('Stripe gateway not implemented yet');
          default:
            throw new Error(`Unknown payment provider: ${String(provider)}`);
        }
      },
    },
  ],
  exports: [PAYMENT_GATEWAY],
})
export class GatewayModule {}
