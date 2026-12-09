import { Payment } from '../../../src/payments/domain/payment.entity.js';
import { PaymentEvent } from '../../../src/payments/domain/types/payment-events.type.js';
import { PaymentStatus } from '../../../src/payments/domain/types/payment-status.type.js';
import { moneyOf, valueOf } from '../shared-kernel/money.fixtures.js';
import {
  CREATED_AT,
  PROVIDER,
  UPDATED_AT,
  newId,
} from './payment.entity.spec.js';

export function createPayments() {
  return Array.from({ length: 5 }, () =>
    valueOf(
      Payment.create(newId(), moneyOf(1050n, 'USD'), PROVIDER, CREATED_AT),
    ),
  );
}

export function rebuildPaymentsFrom(status: PaymentStatus) {
  return Array.from({ length: 5 }, () =>
    valueOf(
      Payment.of(
        newId(),
        moneyOf(1050n, 'USD'),
        PROVIDER,
        status,
        CREATED_AT,
        UPDATED_AT,
      ),
    ),
  );
}

export function applyTransitions(payments: Payment[], events: PaymentEvent[]) {
  return payments.map((p, i) => p.apply(events[i]!));
}
