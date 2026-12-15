import { Test } from '@nestjs/testing';
import {
  PAYMENT_REPOSITORY,
  type PaymentRepository,
} from '../../../src/payments/application/ports/payment-repository.port.js';
import { InMemoryPaymentRepository } from '../../../src/payments/infrastructure/adapters/in-memory-payment-repository.adapter.js';
import { FAKE_GATEWAY_CONFIG } from '../../../src/gateway/gateway.module.js';
import { PAYMENT_GATEWAY } from '../../../src/gateway/index.js';
import { PaymentsModule } from '../../../src/payments/payments.module.js';
import { paymentRepositoryContract } from './payment-repository.contract.js';

paymentRepositoryContract(
  'InMemoryPaymentRepository',
  () => new InMemoryPaymentRepository(),
);

describe('PaymentsModule repository provider', () => {
  it('get_ResolvedTwice_ReturnsTheSameInstance', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [PaymentsModule],
    })
      // Aquí solo importa el repositorio: la pasarela real lee el entorno.
      .overrideProvider(FAKE_GATEWAY_CONFIG)
      .useValue(undefined)
      .overrideProvider(PAYMENT_GATEWAY)
      .useValue({})
      .compile();

    const first = moduleRef.get<PaymentRepository>(PAYMENT_REPOSITORY);
    const second = moduleRef.get<PaymentRepository>(PAYMENT_REPOSITORY);

    expect(first).toBeInstanceOf(InMemoryPaymentRepository);
    expect(first).toBe(second);
  });
});
