import { Result, err, ok } from '../../../common/index.js';
import { Comparable } from '../../../common/utils/comparable.interface.js';
import { CurrencyMismatchError } from '../errors/money/currency-mismatch.error.js';
import { InsufficientAmountError } from '../errors/money/insufficient-amount.error.js';
import { InvalidDecimalStringError } from '../errors/money/invalid-decimal-string.error.js';
import { NegativeAmountMinorError } from '../errors/money/negative-amount.error.js';
import { Currency } from './currency.js';

const DECIMAL_PATTERN = /^(-?)(\d+)(?:\.(\d+))?$/;

export class Money implements Comparable<Money> {
  private constructor(
    private readonly amount_minor_value: bigint,
    private readonly currency_value: Currency,
  ) {}

  get amount_minor() {
    return this.amount_minor_value;
  }
  get currency() {
    return this.currency_value;
  }

  static of(
    amount: bigint,
    currency: Currency,
  ): Result<Money, NegativeAmountMinorError> {
    if (amount < 0n) {
      return err(new NegativeAmountMinorError(amount));
    }

    return ok(new Money(amount, currency));
  }

  public add(other: Money): Result<Money, CurrencyMismatchError> {
    if (!this.currency_value.equals(other.currency_value)) {
      return err(new CurrencyMismatchError(this, other));
    }

    return ok(
      new Money(
        this.amount_minor_value + other.amount_minor_value,
        this.currency_value,
      ),
    );
  }

  public subtract(
    other: Money,
  ): Result<Money, CurrencyMismatchError | InsufficientAmountError> {
    if (!this.currency_value.equals(other.currency_value)) {
      return err(new CurrencyMismatchError(this, other));
    }

    if (this.amount_minor_value < other.amount_minor_value) {
      return err(new InsufficientAmountError(this, other));
    }

    return ok(
      new Money(
        this.amount_minor_value - other.amount_minor_value,
        this.currency_value,
      ),
    );
  }

  public isZero(): boolean {
    return this.amount_minor_value === 0n;
  }

  public isNegative(): boolean {
    return this.amount_minor_value < 0n;
  }

  public equals(other: Money) {
    return (
      this.currency_value.equals(other.currency_value) &&
      this.amount_minor_value == other.amount_minor_value
    );
  }

  static fromDecimalString(
    text: string,
    currency: Currency,
  ): Result<Money, InvalidDecimalStringError | NegativeAmountMinorError> {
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

    if (minorUnits < 0n) {
      return err(new NegativeAmountMinorError(minorUnits));
    }

    return Money.of(minorUnits, currency);
  }

  public toDecimalString(): string {
    const { exponent } = this.currency_value;
    const digits = this.amount_minor_value.toString();

    if (exponent === 0) {
      return digits;
    }

    const padded = digits.padStart(exponent + 1, '0');
    const integerPart = padded.slice(0, padded.length - exponent);
    const fractionPart = padded.slice(padded.length - exponent);

    return `${integerPart}.${fractionPart}`;
  }
}
