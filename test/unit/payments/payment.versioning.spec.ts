import { PAYMENT_ERROR_CODE } from '../../../src/payments/domain/constants/payment-error.constant.js';
import { INITIAL_PAYMENT_VERSION } from '../../../src/payments/domain/constants/payment-version.constant.js';
import { Payment } from '../../../src/payments/domain/payment.entity.js';
import { errorOf, usd, valueOf } from '../shared-kernel/money.fixtures.js';
import {
  AMOUNT_MINOR,
  CREATED_AT,
  newId,
  PROVIDER,
  rebuildPayment,
  UPDATED_AT,
} from './payment.fixtures.js';

const PROVIDER_PAYMENT_ID = 'pi_123';
const FAILURE_CODE = 'CARD_DECLINED';
const SOME_VERSION = 3;

const fullPayment = () =>
  valueOf(
    Payment.of(
      newId(),
      usd(AMOUNT_MINOR),
      PROVIDER,
      'AUTHORIZED',
      CREATED_AT,
      UPDATED_AT,
      SOME_VERSION,
      PROVIDER_PAYMENT_ID,
      FAILURE_CODE,
    ),
  );

describe('Payment version', () => {
  it('create_NewPayment_StartsAtInitialVersion', () => {
    const payment = valueOf(
      Payment.create(newId(), usd(AMOUNT_MINOR), PROVIDER, CREATED_AT),
    );

    expect(payment.version).toBe(INITIAL_PAYMENT_VERSION);
  });

  it.each([
    ['negative', -1],
    ['fractional', 1.5],
    ['NaN', Number.NaN],
    ['infinite', Number.POSITIVE_INFINITY],
    ['beyond the safe range', Number.MAX_SAFE_INTEGER + 1],
  ])('of_%sVersion_ReturnsInvalidPaymentVersionError', (_label, version) => {
    const error = errorOf(
      rebuildPayment('AUTHORIZED', CREATED_AT, UPDATED_AT, version),
    );

    expect(error.code).toBe(PAYMENT_ERROR_CODE.INVALID_VERSION);
  });

  it.each([0, 1, SOME_VERSION])('of_Version%i_ReturnsPayment', (version) => {
    const payment = valueOf(
      rebuildPayment('AUTHORIZED', CREATED_AT, UPDATED_AT, version),
    );

    expect(payment.version).toBe(version);
  });
});

describe('Payment copies', () => {
  it('clone_Payment_KeepsEveryField', () => {
    const payment = fullPayment();

    const copy = payment.clone();

    expect(copy).not.toBe(payment);
    expect(copy.id).toBe(payment.id);
    expect(copy.status).toBe(payment.status);
    expect(copy.version).toBe(SOME_VERSION);
    expect(copy.provider).toBe(PROVIDER);
    expect(copy.provider_payment_id).toBe(PROVIDER_PAYMENT_ID);
    expect(copy.failure_code).toBe(FAILURE_CODE);
    expect(copy.money.equals(payment.money)).toBe(true);
    expect(copy.created_at).toStrictEqual(CREATED_AT);
    expect(copy.updated_at).toStrictEqual(UPDATED_AT);
  });

  it('clone_ThenApplyOnCopy_DoesNotChangeOriginal', () => {
    const payment = valueOf(
      Payment.create(newId(), usd(AMOUNT_MINOR), PROVIDER, CREATED_AT),
    );

    const copy = payment.clone();
    copy.apply('GATEWAY_AUTHORIZED');

    expect(copy.status).toBe('AUTHORIZED');
    expect(payment.status).toBe('CREATION_PENDING');
  });

  it('withNextVersion_Payment_ReturnsCopyOneVersionAheadAndKeepsOriginal', () => {
    const payment = fullPayment();

    const next = payment.withNextVersion();

    expect(next.version).toBe(SOME_VERSION + 1);
    expect(payment.version).toBe(SOME_VERSION);
    expect(next.provider_payment_id).toBe(PROVIDER_PAYMENT_ID);
    expect(next.failure_code).toBe(FAILURE_CODE);
  });

  it('withInitialVersion_PaymentWithVersion_ReturnsCopyAtInitialVersion', () => {
    const payment = fullPayment();

    const initial = payment.withInitialVersion();

    expect(initial.version).toBe(INITIAL_PAYMENT_VERSION);
    expect(payment.version).toBe(SOME_VERSION);
    expect(initial.status).toBe(payment.status);
  });
});
