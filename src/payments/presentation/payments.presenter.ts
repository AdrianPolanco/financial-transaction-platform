import {
  type AppError,
  BusinessRuleError,
  ConflictError,
  NotFoundError,
  type Result,
  UnexpectedError,
  ValidationError,
  err,
  ok,
} from '../../common/index.js';
import type { CreatePaymentRes } from '../application/useCases/create/create-payment.use-case.js';
import {
  PAYMENT_USE_CASE_OUTCOME,
  type PaymentUseCaseOutcome,
} from '../application/useCases/outcomes.type.js';
import type { PaymentOperationRes } from '../application/useCases/payment-operation.type.js';
import type { Payment } from '../domain/payment.entity.js';

const FALLBACK_REASON = 'The payment could not be processed.';

export const PAYMENT_ERROR_CODE = {
  Rejected: 'PAYMENT_REJECTED',
  InvalidTransition: 'PAYMENT_INVALID_TRANSITION',
} as const;

export type PaymentView = {
  id: string;
  status: string;
  amount: string;
  currencyId: string;
  providerRef: string | null;
  createdAt: string;
  updatedAt: string;
};

export type PaymentOperationView = {
  paymentId: string;
  outcome: PaymentUseCaseOutcome;
  effect: string | null;
  previousStatus: string | null;
  currentStatus: string | null;
};

export function toPaymentView(payment: Payment): PaymentView {
  return {
    id: payment.id,
    status: payment.status,
    amount: payment.money.toDecimalString(),
    currencyId: payment.money.currency.code,
    providerRef: payment.provider_payment_id ?? null,
    createdAt: payment.created_at.toISOString(),
    updatedAt: payment.updated_at.toISOString(),
  };
}

/**
 * Los `outcome` que cortan la operación se traducen a un error de aplicación y el
 * resto (SUCCESS, UNCERTAIN) sigue como éxito: el pago existe y su estado dice
 * en qué quedó. El filtro global convierte el error en Problem Details.
 */
function toError(
  outcome: PaymentUseCaseOutcome,
  reason?: string,
): AppError | null {
  const message = reason ?? FALLBACK_REASON;

  switch (outcome) {
    case PAYMENT_USE_CASE_OUTCOME.VALIDATION_ERROR:
      return new ValidationError([], message);
    case PAYMENT_USE_CASE_OUTCOME.NOT_FOUND:
      return new NotFoundError(message);
    case PAYMENT_USE_CASE_OUTCOME.INVALID_TRANSITION:
      return new ConflictError(message, {
        code: PAYMENT_ERROR_CODE.InvalidTransition,
      });
    case 'REJECTED':
      return new BusinessRuleError(message, {
        code: PAYMENT_ERROR_CODE.Rejected,
      });
    // Sin tipo propio en `ErrorKind` (503): el mapeo fino llega en F1.9.
    case 'RETRYABLE_ERROR':
      return new UnexpectedError(message);
    default:
      return null;
  }
}

export type CreatedPaymentView = PaymentOperationView & {
  amount: string | null;
  currencyId: string | null;
  providerRef: string | null;
  createdAt: string | null;
};

export function presentCreate(
  res: CreatePaymentRes,
): Result<CreatedPaymentView> {
  const error = toError(res.outcome, res.reason);
  if (error) {
    return err(error);
  }
  return ok({
    paymentId: res.paymentId ?? '',
    outcome: res.outcome,
    effect: res.effect ?? null,
    previousStatus: res.previousStatus ?? null,
    currentStatus: res.currentStatus ?? null,
    amount: res.money?.toDecimalString() ?? null,
    currencyId: res.money?.currency.code ?? null,
    providerRef: res.providerRef ?? null,
    createdAt: res.createdAt?.toISOString() ?? null,
  });
}

export function presentOperation(
  res: PaymentOperationRes,
): Result<PaymentOperationView> {
  const error = toError(res.outcome, res.reason);
  if (error) {
    return err(error);
  }
  return ok({
    paymentId: res.paymentId,
    outcome: res.outcome,
    effect: res.effect ?? null,
    previousStatus: res.previousStatus ?? null,
    currentStatus: res.currentStatus ?? null,
  });
}
