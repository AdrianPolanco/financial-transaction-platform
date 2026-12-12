import { Payment } from '../../../src/payments/domain/payment.entity.js';
import { PaymentStatus } from '../../../src/payments/domain/types/payment-status.type.js';
import { moneyOf, valueOf } from '../shared-kernel/money.fixtures.js';
import { CREATED_AT, PROVIDER, UPDATED_AT, newId } from './payment.fixtures.js';

/** Reconstruye un pago que ya está en `status`, sin pasar por las transiciones. */
export function paymentIn(status: PaymentStatus) {
  return valueOf(
    Payment.of(
      newId(),
      moneyOf(1050n, 'USD'),
      PROVIDER,
      status,
      CREATED_AT,
      UPDATED_AT,
      0,
    ),
  );
}
