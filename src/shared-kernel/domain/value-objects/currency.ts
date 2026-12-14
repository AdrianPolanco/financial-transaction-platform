import { UnsupportedCurrencyError } from '../errors/currency/unsupported-currency.error.js';
import { InvalidCurrencyExponentError } from '../errors/currency/invalid-currency-exponent.error.js';
import { Comparable } from '../../../common/utils/comparable.interface.js';
import { Result, err, ok } from '../../../common/index.js';

export const EXPONENTS: Record<string, number> = {
  DOP: 2,
  USD: 2,
};

export const CURRENCY_IDS = {
  DOP: 'DOP',
  USD: 'USD',
} as const;

export type CurrencyId = (typeof CURRENCY_IDS)[keyof typeof CURRENCY_IDS];

export class Currency implements Comparable<Currency> {
  private constructor(
    readonly code: CurrencyId,
    readonly exponent: number,
  ) {}

  static readonly ALLOWED_CURRENCIES: ReadonlySet<string> = new Set([
    'USD',
    'DOP',
  ]);

  static of(
    code: CurrencyId,
  ): Result<Currency, UnsupportedCurrencyError | InvalidCurrencyExponentError> {
    if (!this.ALLOWED_CURRENCIES.has(code)) {
      return err(new UnsupportedCurrencyError(code));
    }

    const exponent = EXPONENTS[code];

    if (!exponent) {
      return err(new InvalidCurrencyExponentError(code));
    }

    return ok(new Currency(code, exponent));
  }

  public equals(other: Currency): boolean {
    return this.code === other.code && this.exponent === other.exponent;
  }
}
