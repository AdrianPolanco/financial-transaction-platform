import {
  PaymentEvent,
  TransitionResult,
} from '../types/payment-events.type.js';
import { PaymentStatus } from '../types/payment-status.type.js';

const applied = (next: PaymentStatus): TransitionResult => ({
  kind: 'APPLIED',
  next,
});

const NO_OP: TransitionResult = { kind: 'NO_OP' };
const CONFLICT: TransitionResult = { kind: 'INVALID', reason: 'CONFLICT' };
const IMPOSSIBLE: TransitionResult = { kind: 'INVALID', reason: 'IMPOSSIBLE' };

/**
 *   APPLIED  -> transición real
 *   NO_OP    -> duplicado o atrasado
 *   CONFLICT -> contradice lo ya sabido
 *   IMPOSSIBLE -> no tiene sentido desde ese estado
 */
export const PAYMENT_TRANSITIONS: Readonly<
  Record<PaymentStatus, Readonly<Record<PaymentEvent, TransitionResult>>>
> = {
  CREATION_PENDING: {
    GATEWAY_AUTHORIZED: applied('AUTHORIZED'),
    GATEWAY_REJECTED: applied('FAILED'),
    GATEWAY_UNCERTAIN: applied('UNKNOWN'),
    CAPTURE_SUCCEEDED: IMPOSSIBLE,
    CANCEL_SUCCEEDED: IMPOSSIBLE,
  },
  UNKNOWN: {
    GATEWAY_AUTHORIZED: applied('AUTHORIZED'),
    GATEWAY_REJECTED: applied('FAILED'),
    GATEWAY_UNCERTAIN: NO_OP,
    CAPTURE_SUCCEEDED: IMPOSSIBLE,
    CANCEL_SUCCEEDED: IMPOSSIBLE,
  },
  AUTHORIZED: {
    GATEWAY_AUTHORIZED: NO_OP,
    GATEWAY_REJECTED: CONFLICT,
    GATEWAY_UNCERTAIN: NO_OP,
    CAPTURE_SUCCEEDED: applied('CAPTURED'),
    CANCEL_SUCCEEDED: applied('CANCELLED'),
  },
  CANCELLED: {
    GATEWAY_AUTHORIZED: NO_OP,
    GATEWAY_REJECTED: CONFLICT,
    GATEWAY_UNCERTAIN: NO_OP,
    CAPTURE_SUCCEEDED: IMPOSSIBLE,
    CANCEL_SUCCEEDED: NO_OP,
  },
  FAILED: {
    GATEWAY_AUTHORIZED: CONFLICT,
    GATEWAY_REJECTED: NO_OP,
    GATEWAY_UNCERTAIN: NO_OP,
    CAPTURE_SUCCEEDED: IMPOSSIBLE,
    CANCEL_SUCCEEDED: IMPOSSIBLE,
  },
  CAPTURED: {
    GATEWAY_AUTHORIZED: NO_OP,
    GATEWAY_REJECTED: CONFLICT,
    GATEWAY_UNCERTAIN: NO_OP,
    CAPTURE_SUCCEEDED: NO_OP,
    CANCEL_SUCCEEDED: IMPOSSIBLE,
  },
};

export function decideTransition(
  status: PaymentStatus,
  event: PaymentEvent,
): TransitionResult {
  return PAYMENT_TRANSITIONS[status][event];
}
