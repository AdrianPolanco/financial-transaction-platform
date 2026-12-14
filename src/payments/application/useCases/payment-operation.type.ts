import { TransitionResultKind } from '../../domain/types/payment-events.type.js';
import { PaymentId } from '../../domain/types/payment-id.type.js';
import { PaymentStatus } from '../../domain/types/payment-status.type.js';
import { PaymentUseCaseOutcome } from './outcomes.type.js';

/** Respuesta común de las operaciones sobre un pago existente (capturar, cancelar). */
export type PaymentOperationRes = {
  outcome: PaymentUseCaseOutcome;
  reason?: string;
  effect?: TransitionResultKind;
  paymentId: PaymentId;
  providerRef?: string;
  previousStatus?: PaymentStatus;
  currentStatus?: PaymentStatus;
};
