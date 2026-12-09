import { Payment } from '../../../src/payments/domain/payment.entity.js';
import { PaymentEvent } from '../../../src/payments/domain/types/payment-events.type.js';
import { PaymentStatus } from '../../../src/payments/domain/types/payment-status.type.js';
import {
  DEFAULT_EXPONENT,
  moneyOf,
  valueOf,
} from '../shared-kernel/money.fixtures.js';
import {
  AMOUNT_MINOR,
  CREATED_AT,
  newId,
  paymentIn,
  PROVIDER,
} from './payment.fixtures.js';

type Expected =
  | { result: 'APPLIED'; next: PaymentStatus }
  | { result: 'NO_OP' }
  | { result: 'INVALID'; reason: 'CONFLICT' | 'IMPOSSIBLE' };

type TransitionCase = [
  from: PaymentStatus,
  event: PaymentEvent,
  expected: Expected,
  finalStatus: PaymentStatus,
];

const applied = (next: PaymentStatus): Expected => ({
  result: 'APPLIED',
  next,
});
const NO_OP: Expected = { result: 'NO_OP' };
const CONFLICT: Expected = { result: 'INVALID', reason: 'CONFLICT' };
const IMPOSSIBLE: Expected = { result: 'INVALID', reason: 'IMPOSSIBLE' };

// Escrita a mano a propósito: si se generara desde PAYMENT_TRANSITIONS, el test
// validaría la tabla contra sí misma y no detectaría un cambio accidental.
const TRANSITIONS: TransitionCase[] = [
  [
    'CREATION_PENDING',
    'GATEWAY_AUTHORIZED',
    applied('AUTHORIZED'),
    'AUTHORIZED',
  ],
  ['CREATION_PENDING', 'GATEWAY_REJECTED', applied('FAILED'), 'FAILED'],
  ['CREATION_PENDING', 'GATEWAY_UNCERTAIN', applied('UNKNOWN'), 'UNKNOWN'],
  ['CREATION_PENDING', 'CAPTURE_SUCCEEDED', IMPOSSIBLE, 'CREATION_PENDING'],
  ['CREATION_PENDING', 'CANCEL_SUCCEEDED', IMPOSSIBLE, 'CREATION_PENDING'],

  ['UNKNOWN', 'GATEWAY_AUTHORIZED', applied('AUTHORIZED'), 'AUTHORIZED'],
  ['UNKNOWN', 'GATEWAY_REJECTED', applied('FAILED'), 'FAILED'],
  ['UNKNOWN', 'GATEWAY_UNCERTAIN', NO_OP, 'UNKNOWN'],
  ['UNKNOWN', 'CAPTURE_SUCCEEDED', IMPOSSIBLE, 'UNKNOWN'],
  ['UNKNOWN', 'CANCEL_SUCCEEDED', IMPOSSIBLE, 'UNKNOWN'],

  ['AUTHORIZED', 'GATEWAY_AUTHORIZED', NO_OP, 'AUTHORIZED'],
  ['AUTHORIZED', 'GATEWAY_REJECTED', CONFLICT, 'AUTHORIZED'],
  ['AUTHORIZED', 'GATEWAY_UNCERTAIN', NO_OP, 'AUTHORIZED'],
  ['AUTHORIZED', 'CAPTURE_SUCCEEDED', applied('CAPTURED'), 'CAPTURED'],
  ['AUTHORIZED', 'CANCEL_SUCCEEDED', applied('CANCELLED'), 'CANCELLED'],

  ['CANCELLED', 'GATEWAY_AUTHORIZED', NO_OP, 'CANCELLED'],
  ['CANCELLED', 'GATEWAY_REJECTED', CONFLICT, 'CANCELLED'],
  ['CANCELLED', 'GATEWAY_UNCERTAIN', NO_OP, 'CANCELLED'],
  ['CANCELLED', 'CAPTURE_SUCCEEDED', IMPOSSIBLE, 'CANCELLED'],
  ['CANCELLED', 'CANCEL_SUCCEEDED', NO_OP, 'CANCELLED'],

  ['FAILED', 'GATEWAY_AUTHORIZED', CONFLICT, 'FAILED'],
  ['FAILED', 'GATEWAY_REJECTED', NO_OP, 'FAILED'],
  ['FAILED', 'GATEWAY_UNCERTAIN', NO_OP, 'FAILED'],
  ['FAILED', 'CAPTURE_SUCCEEDED', IMPOSSIBLE, 'FAILED'],
  ['FAILED', 'CANCEL_SUCCEEDED', IMPOSSIBLE, 'FAILED'],

  ['CAPTURED', 'GATEWAY_AUTHORIZED', NO_OP, 'CAPTURED'],
  ['CAPTURED', 'GATEWAY_REJECTED', CONFLICT, 'CAPTURED'],
  ['CAPTURED', 'GATEWAY_UNCERTAIN', NO_OP, 'CAPTURED'],
  ['CAPTURED', 'CAPTURE_SUCCEEDED', NO_OP, 'CAPTURED'],
  ['CAPTURED', 'CANCEL_SUCCEEDED', IMPOSSIBLE, 'CAPTURED'],
];

describe('Payment states', () => {
  it('Payment_Create_Returns_Payment_In_CreationPending_State', () => {
    const id = newId();
    const payment = valueOf(
      Payment.create(id, moneyOf(AMOUNT_MINOR, 'USD'), PROVIDER, CREATED_AT),
    );

    expect(payment.id).toBe(id);
    expect(payment.money.amount_minor).toBe(AMOUNT_MINOR);
    expect(payment.money.currency.code).toBe('USD');
    expect(payment.money.currency.exponent).toBe(DEFAULT_EXPONENT);
    expect(payment.provider).toBe(PROVIDER);
    expect(payment.status).toBe('CREATION_PENDING');
  });

  it.each(TRANSITIONS)(
    'apply_From%s_On%s_Returns%j_AndStatusBecomes%s',
    (from, event, expected, finalStatus) => {
      const payment = paymentIn(from);

      const transition = payment.apply(event);

      expect(transition).toMatchObject({ previous: from, ...expected });
      expect(payment.status).toBe(finalStatus);
    },
  );
});
