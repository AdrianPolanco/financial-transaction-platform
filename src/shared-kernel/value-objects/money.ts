import { err, ok, Result } from '../../common/index.js';
import { Comparable } from '../../common/utils/comparable.interface.js';
import { CurrencyMismatchError } from '../errors/money/currency-mismatch.error.js';
import { InsufficientAmountError } from '../errors/money/insufficient-amount.error.js';
import { InvalidDecimalStringError } from '../errors/money/invalid-decimal-string.error.js';
import { NegativeAmountError } from '../errors/money/negative-amount.error.js';
import { Currency } from './currency.js';

const DECIMAL_PATTERN = /^(-?)(\d+)(?:\.(\d+))?$/;

export class Money implements Comparable<Money> {
  private constructor(
    readonly amount: bigint,
    readonly currency: Currency,
  ) {}

  static of(
    amount: bigint,
    currency: Currency,
  ): Result<Money, NegativeAmountError> {
    if (amount < 0n) {
      return err(new NegativeAmountError(amount));
    }

    return ok(new Money(amount, currency));
  }

  public add(other: Money): Result<Money, CurrencyMismatchError> {
    if (!this.currency.equals(other.currency)) {
      return err(new CurrencyMismatchError(this, other));
    }

    return ok(new Money(this.amount + other.amount, this.currency));
  }

  public subtract(
    other: Money,
  ): Result<Money, CurrencyMismatchError | InsufficientAmountError> {
    if (!this.currency.equals(other.currency)) {
      return err(new CurrencyMismatchError(this, other));
    }

    if (this.amount < other.amount) {
      return err(new InsufficientAmountError(this, other));
    }

    return ok(new Money(this.amount - other.amount, this.currency));
  }

  public isZero(): boolean {
    return this.amount === 0n;
  }

  public isNegative(): boolean {
    return this.amount < 0n;
  }

  public equals(other: Money) {
    return this.currency.equals(other.currency) && this.amount == other.amount;
  }

  static fromDecimalString(
    text: string,
    currency: Currency,
  ): Result<Money, InvalidDecimalStringError | NegativeAmountError> {
    const match = DECIMAL_PATTERN.exec(text);

    if (!match) {
      return err(new InvalidDecimalStringError(text));
    }

    const [, sign, integerPart, fractionPart = ''] = match;

    if (fractionPart.length > currency.exponent) {
      return err(new InvalidDecimalStringError(text));
    }

    const minorUnits = BigInt(
      `${sign}${integerPart}${fractionPart.padEnd(currency.exponent, '0')}`,
    );

    return Money.of(minorUnits, currency);
  }

  public toDecimalString(): string {
    const { exponent } = this.currency;
    const digits = this.amount.toString();

    if (exponent === 0) {
      return digits;
    }

    const padded = digits.padStart(exponent + 1, '0');
    const integerPart = padded.slice(0, padded.length - exponent);
    const fractionPart = padded.slice(padded.length - exponent);

    return `${integerPart}.${fractionPart}`;
  }
}
