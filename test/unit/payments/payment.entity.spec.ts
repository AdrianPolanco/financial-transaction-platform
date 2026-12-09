import { Payment } from '../../../src/payments/domain/payment.entity.js';
import { PaymentId } from '../../../src/payments/domain/types/payment-id.type.js';
import { UuidV7PaymentIdGenerator } from '../../../src/payments/infrastructure/uuid-v7-payment-id.generator.js';
import { errorOf, usd, valueOf } from '../shared-kernel/money.fixtures.js';

export const PROVIDER = 'fake';
export const CREATED_AT = new Date('2026-01-01T00:00:00.000Z');
export const UPDATED_AT = new Date('2026-01-02T00:00:00.000Z');
const ONE_DAY_MS = 86_400_000;
const FUTURE_CODE = 'PAYMENT_IN_FUTURE';
const UPDATED_BEFORE_CODE = 'PAYMENT_UPDATED_BEFORE_CREATION';

export function newId(): PaymentId {
  return new UuidV7PaymentIdGenerator().next();
}

describe('Payment.create', () => {
  it('create_PastDate_ReturnsPendingPayment', () => {
    const payment = valueOf(
      Payment.create(newId(), usd(1050n), PROVIDER, CREATED_AT),
    );

    expect(payment.status).toBe('CREATION_PENDING');
    expect(payment.created_at).toStrictEqual(CREATED_AT);
    expect(payment.updated_at).toStrictEqual(CREATED_AT);
    expect(payment.provider_payment_id).toBeNull();
    expect(payment.failure_code).toBeNull();
  });

  it('create_FutureDate_ReturnsPaymentInFutureError', () => {
    const error = errorOf(
      Payment.create(
        newId(),
        usd(1050n),
        PROVIDER,
        new Date(Date.now() + ONE_DAY_MS),
      ),
    );

    expect(error.code).toBe(FUTURE_CODE);
  });
});

describe('Payment.of', () => {
  it('of_UpdatedAfterCreated_ReturnsPayment', () => {
    const payment = valueOf(
      Payment.of(
        newId(),
        usd(1050n),
        PROVIDER,
        'AUTHORIZED',
        CREATED_AT,
        UPDATED_AT,
      ),
    );

    expect(payment.status).toBe('AUTHORIZED');
    expect(payment.updated_at).toStrictEqual(UPDATED_AT);
  });

  it('of_UpdatedEqualToCreated_ReturnsPayment', () => {
    const payment = valueOf(
      Payment.of(
        newId(),
        usd(1050n),
        PROVIDER,
        'CREATION_PENDING',
        CREATED_AT,
        new Date(CREATED_AT.getTime()),
      ),
    );

    expect(payment.status).toBe('CREATION_PENDING');
  });

  it('of_UpdatedBeforeCreated_ReturnsPaymentUpdatedBeforeCreationError', () => {
    const error = errorOf(
      Payment.of(
        newId(),
        usd(1050n),
        PROVIDER,
        'AUTHORIZED',
        UPDATED_AT,
        CREATED_AT,
      ),
    );

    expect(error.code).toBe(UPDATED_BEFORE_CODE);
  });

  it('of_FutureCreatedAt_ReturnsPaymentInFutureError', () => {
    const future = new Date(Date.now() + ONE_DAY_MS);

    const error = errorOf(
      Payment.of(newId(), usd(1050n), PROVIDER, 'AUTHORIZED', future, future),
    );

    expect(error.code).toBe(FUTURE_CODE);
  });
});
