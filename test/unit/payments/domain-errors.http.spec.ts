import { HttpStatus } from '@nestjs/common';
import type { AppError } from '../../../src/common/index.js';
import { fromAppError } from '../../../src/common/http/problem-details.js';
import { parseMoney } from '../../../src/common/helpers/money.helper.js';
import { InvalidPaymentTransitionError } from '../../../src/payments/domain/errors/invalid-payment-transition.error.js';
import { InvalidPaymentVersionError } from '../../../src/payments/domain/errors/invalid-payment-version.error.js';
import { PaymentAlreadyExistsError } from '../../../src/payments/domain/errors/payment-existing.error.js';
import { PaymentInFutureError } from '../../../src/payments/domain/errors/payment-in-future.error.js';
import { PaymentNotFoundError } from '../../../src/payments/domain/errors/payment-not-found.error.js';
import { PaymentRejectedError } from '../../../src/payments/domain/errors/payment-rejected.error.js';
import { PaymentUpdateConflictError } from '../../../src/payments/domain/errors/payment-update-conflict.error.js';
import { PaymentUpdatedBeforeCreationError } from '../../../src/payments/domain/errors/payment-updated-before-creation.error.js';
import { InvalidCurrencyExponentError } from '../../../src/shared-kernel/domain/errors/currency/invalid-currency-exponent.error.js';
import { UnsupportedCurrencyError } from '../../../src/shared-kernel/domain/errors/currency/unsupported-currency.error.js';
import { CurrencyMismatchError } from '../../../src/shared-kernel/domain/errors/money/currency-mismatch.error.js';
import { InsufficientAmountError } from '../../../src/shared-kernel/domain/errors/money/insufficient-amount.error.js';
import { InvalidDecimalStringError } from '../../../src/shared-kernel/domain/errors/money/invalid-decimal-string.error.js';
import { NegativeAmountMinorError } from '../../../src/shared-kernel/domain/errors/money/negative-amount.error.js';
import { valueOf } from '../shared-kernel/money.fixtures.js';

const INSTANCE = '/api/v1/payments/1';
const REQUEST_ID = '0199aaaa-bbbb-7ccc-8ddd-eeeeeeeeeeee';

const usd = valueOf(parseMoney('USD', '10.00'));
const dop = valueOf(parseMoney('DOP', '10.00'));
const NOW = new Date('2026-01-01T00:00:00Z');

/** Cada error de dominio con el estado HTTP y el código estable que debe producir. */
const CASES: readonly (readonly [
  name: string,
  error: AppError,
  status: HttpStatus,
  code: string,
])[] = [
  [
    'PaymentNotFoundError',
    new PaymentNotFoundError(),
    HttpStatus.NOT_FOUND,
    'PAYMENT_NOT_FOUND',
  ],
  [
    'InvalidPaymentTransitionError',
    new InvalidPaymentTransitionError(),
    HttpStatus.CONFLICT,
    'PAYMENT_INVALID_TRANSITION',
  ],
  [
    'PaymentAlreadyExistsError',
    new PaymentAlreadyExistsError(),
    HttpStatus.CONFLICT,
    'PAYMENT_ALREADY_EXISTS',
  ],
  [
    'PaymentUpdateConflictError',
    new PaymentUpdateConflictError(),
    HttpStatus.CONFLICT,
    'PAYMENT_UPDATE_CONFLICT',
  ],
  [
    'PaymentRejectedError',
    new PaymentRejectedError(),
    HttpStatus.UNPROCESSABLE_ENTITY,
    'PAYMENT_REJECTED',
  ],
  [
    'InvalidPaymentVersionError',
    new InvalidPaymentVersionError(-1),
    HttpStatus.UNPROCESSABLE_ENTITY,
    'PAYMENT_INVALID_VERSION',
  ],
  [
    'PaymentInFutureError',
    new PaymentInFutureError(NOW, NOW),
    HttpStatus.UNPROCESSABLE_ENTITY,
    'PAYMENT_IN_FUTURE',
  ],
  [
    'PaymentUpdatedBeforeCreationError',
    new PaymentUpdatedBeforeCreationError(NOW, NOW),
    HttpStatus.UNPROCESSABLE_ENTITY,
    'PAYMENT_UPDATED_BEFORE_CREATION',
  ],
  [
    'CurrencyMismatchError',
    new CurrencyMismatchError(usd, dop),
    HttpStatus.UNPROCESSABLE_ENTITY,
    'DIFFERENT_CURRENCIES_OPERATION',
  ],
  [
    'InsufficientAmountError',
    new InsufficientAmountError(usd, usd),
    HttpStatus.UNPROCESSABLE_ENTITY,
    'INSUFFICIENT_AMOUNT',
  ],
  [
    'NegativeAmountMinorError',
    new NegativeAmountMinorError(-1n),
    HttpStatus.UNPROCESSABLE_ENTITY,
    'NEGATIVE_AMOUNT',
  ],
  [
    'UnsupportedCurrencyError',
    new UnsupportedCurrencyError('XXX'),
    HttpStatus.UNPROCESSABLE_ENTITY,
    'UNSUPPORTED_CURRENCY',
  ],
  [
    'InvalidCurrencyExponentError',
    new InvalidCurrencyExponentError('XXX'),
    HttpStatus.UNPROCESSABLE_ENTITY,
    'INVALID_CURRENCY_EXPONENT',
  ],
  [
    'InvalidDecimalStringError',
    new InvalidDecimalStringError('abc'),
    HttpStatus.BAD_REQUEST,
    'INVALID_DECIMAL_STRING',
  ],
];

describe('Domain errors to HTTP', () => {
  it.each(CASES)(
    'fromAppError_%s_MapsStatusCodeAndStableShape',
    (_name, error, status, code) => {
      const problem = fromAppError(error, INSTANCE, REQUEST_ID);

      expect(problem).toMatchObject({
        status,
        code,
        message: error.message,
        requestId: REQUEST_ID,
        instance: INSTANCE,
      });
    },
  );
});
