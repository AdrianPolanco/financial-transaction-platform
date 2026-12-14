import {
  type ProviderOutcome,
  PROVIDER_OUTCOME,
} from '../../../src/configuration/validation/schemas/index.js';
import { CancelPaymentUseCase } from '../../../src/payments/application/useCases/cancel/cancel.use-case.js';
import { CapturePaymentUseCase } from '../../../src/payments/application/useCases/capture/capture.use-case.js';
import { CreatePaymentUseCase } from '../../../src/payments/application/useCases/create/create-payment.use-case.js';
import { PaymentId } from '../../../src/payments/domain/types/payment-id.type.js';
import { InMemoryPaymentRepository } from '../../../src/payments/infrastructure/adapters/in-memory-payment-repository.adapter.js';
import { gatewayWith } from '../gateway/fake-payment-gateway.fixtures.js';
import { newId } from './payment.fixtures.js';

export const AMOUNT = '10.50';
export const CURRENCY = 'USD';
export const MISSING_PAYMENT_ID = newId();

type Outcomes = {
  creation?: ProviderOutcome;
  capture?: ProviderOutcome;
  cancel?: ProviderOutcome;
};

/**
 * Repo en memoria + Fake compartidos por los tres casos de uso, como en la
 * app real. `createAuthorized` deja un pago AUTHORIZED listo para operar.
 */
export function useCasesWith(outcomes: Outcomes = {}) {
  const paymentId: PaymentId = newId();
  const repository = new InMemoryPaymentRepository();
  const gateway = gatewayWith({
    creation: { outcome: outcomes.creation ?? PROVIDER_OUTCOME.SUCCESS },
    capture: { outcome: outcomes.capture ?? PROVIDER_OUTCOME.SUCCESS },
    cancel: { outcome: outcomes.cancel ?? PROVIDER_OUTCOME.SUCCESS },
  });
  const create = new CreatePaymentUseCase(
    { next: () => paymentId },
    repository,
    gateway,
  );
  const capture = new CapturePaymentUseCase(repository, gateway);
  const cancel = new CancelPaymentUseCase(repository, gateway);

  return {
    paymentId,
    repository,
    gateway,
    capture,
    cancel,
    createAuthorized: () =>
      create.execute({ amount: AMOUNT, currencyId: CURRENCY }),
  };
}
