import { UnsupportedCurrencyError } from '../errors/currency/unsupported-currency.error.js';
import { InvalidCurrencyExponentError } from '../errors/currency/invalid-currency-exponent.error.js';
import { Comparable } from '../../../common/utils/comparable.interface.js';
import { Result, err, ok } from '../../../common/index.js';

export const EXPONENTS: Record<string, number> = {
  DOP: 2,
  USD: 2,
};

export class Currency implements Comparable<Currency> {
  private constructor(
    readonly code: string,
    readonly exponent: number,
  ) {}

  static readonly ALLOWED_CURRENCIES: ReadonlySet<string> = new Set([
    'USD',
    'DOP',
  ]);

  static of(
    code: string,
    exponent: number,
  ): Result<Currency, UnsupportedCurrencyError | InvalidCurrencyExponentError> {
    if (!this.ALLOWED_CURRENCIES.has(code)) {
      return err(new UnsupportedCurrencyError(code));
    }

    if (exponent != EXPONENTS[code]) {
      return err(new InvalidCurrencyExponentError(exponent, code));
    }

    return ok(new Currency(code, exponent));
  }

  public equals(other: Currency): boolean {
    return this.code === other.code && this.exponent === other.exponent;
  }
}
