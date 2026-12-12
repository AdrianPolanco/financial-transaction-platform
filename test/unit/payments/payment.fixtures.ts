import { INITIAL_PAYMENT_VERSION } from '../../../src/payments/domain/constants/payment-version.constant.js';
import { Payment } from '../../../src/payments/domain/payment.entity.js';
import { PaymentId } from '../../../src/payments/domain/types/payment-id.type.js';
import { PaymentStatus } from '../../../src/payments/domain/types/payment-status.type.js';
import { UuidV7IdGenerator } from '../../../src/shared-kernel/infrastructure/adapters/uuid-v7-id-generator.adapter.js';
import { usd, valueOf } from '../shared-kernel/money.fixtures.js';

export const PROVIDER = 'fake';
export const CREATED_AT = new Date('2026-01-01T00:00:00.000Z');
export const UPDATED_AT = new Date('2026-01-02T00:00:00.000Z');
export const ONE_DAY_MS = 86_400_000;
export const AMOUNT_MINOR = 1050n;

export function newId(): PaymentId {
  return new UuidV7IdGenerator<PaymentId>().next();
}

/** Resultado de `Payment.of` con valores por defecto; permite variar estado y fechas. */
export function rebuildPayment(
  status: PaymentStatus,
  createdAt: Date = CREATED_AT,
  updatedAt: Date = UPDATED_AT,
  version: number = INITIAL_PAYMENT_VERSION,
) {
  return Payment.of(
    newId(),
    usd(AMOUNT_MINOR),
    PROVIDER,
    status,
    createdAt,
    updatedAt,
    version,
  );
}

/** Pago ya reconstruido en `status`, sin pasar por las transiciones. */
export function paymentIn(status: PaymentStatus) {
  return valueOf(rebuildPayment(status));
}
