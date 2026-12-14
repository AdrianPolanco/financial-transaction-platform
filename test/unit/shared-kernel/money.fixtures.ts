import type { AppError, Result } from '../../../src/common/index.js';
import {
  Currency,
  CurrencyId,
} from '../../../src/shared-kernel/domain/value-objects/currency.js';
import { Money } from '../../../src/shared-kernel/domain/value-objects/money.js';

export const USD = 'USD';
export const DOP = 'DOP';
export const DEFAULT_EXPONENT = 2;

/** Desenvuelve un `Ok`; si es `Err`, falla el test con el motivo. */
export function valueOf<T, E extends AppError>(result: Result<T, E>): T {
  if (result.isErr()) {
    throw new Error(
      `Expected Ok but got ${result.error.code}: ${result.error.message}`,
    );
  }
  return result.value;
}

/** Desenvuelve un `Err`; si es `Ok`, falla el test. */
export function errorOf<T, E extends AppError>(result: Result<T, E>): E {
  if (result.isOk()) {
    throw new Error('Expected Err but got Ok');
  }
  return result.error;
}

export function currencyOf(code: CurrencyId): Currency {
  return valueOf(Currency.of(code));
}

export function moneyOf(amount: bigint, code: CurrencyId): Money {
  return valueOf(Money.of(amount, currencyOf(code)));
}

export function usd(amount: bigint): Money {
  return moneyOf(amount, USD);
}

export function dop(amount: bigint): Money {
  return moneyOf(amount, DOP);
}
