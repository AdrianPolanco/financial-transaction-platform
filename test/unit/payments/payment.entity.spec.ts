import { Payment } from '../../../src/payments/domain/payment.entity.js';
import { errorOf, usd, valueOf } from '../shared-kernel/money.fixtures.js';
import {
  AMOUNT_MINOR,
  CREATED_AT,
  newId,
  ONE_DAY_MS,
  PROVIDER,
  rebuildPayment,
  UPDATED_AT,
} from './payment.fixtures.js';

const FUTURE_CODE = 'PAYMENT_IN_FUTURE';
const UPDATED_BEFORE_CODE = 'PAYMENT_UPDATED_BEFORE_CREATION';

const inTheFuture = () => new Date(Date.now() + ONE_DAY_MS);

describe('Payment.create', () => {
  it('create_PastDate_ReturnsPendingPayment', () => {
    const payment = valueOf(
      Payment.create(newId(), usd(AMOUNT_MINOR), PROVIDER, CREATED_AT),
    );

    expect(payment.status).toBe('CREATION_PENDING');
    expect(payment.created_at).toStrictEqual(CREATED_AT);
    expect(payment.updated_at).toStrictEqual(CREATED_AT);
    expect(payment.provider_payment_id).toBeNull();
    expect(payment.failure_code).toBeNull();
  });

  it('create_FutureDate_ReturnsPaymentInFutureError', () => {
    const error = errorOf(
      Payment.create(newId(), usd(AMOUNT_MINOR), PROVIDER, inTheFuture()),
    );

    expect(error.code).toBe(FUTURE_CODE);
  });
});

describe('Payment.of', () => {
  it('of_UpdatedAfterCreated_ReturnsPayment', () => {
    const payment = valueOf(rebuildPayment('AUTHORIZED'));

    expect(payment.status).toBe('AUTHORIZED');
    expect(payment.updated_at).toStrictEqual(UPDATED_AT);
  });

  it('of_UpdatedEqualToCreated_ReturnsPayment', () => {
    const payment = valueOf(
      rebuildPayment('CREATION_PENDING', CREATED_AT, new Date(CREATED_AT)),
    );

    expect(payment.status).toBe('CREATION_PENDING');
  });

  it('of_UpdatedBeforeCreated_ReturnsPaymentUpdatedBeforeCreationError', () => {
    const error = errorOf(rebuildPayment('AUTHORIZED', UPDATED_AT, CREATED_AT));

    expect(error.code).toBe(UPDATED_BEFORE_CODE);
  });

  it('of_FutureCreatedAt_ReturnsPaymentInFutureError', () => {
    const future = inTheFuture();

    const error = errorOf(rebuildPayment('AUTHORIZED', future, future));

    expect(error.code).toBe(FUTURE_CODE);
  });
});
