import { ErrorKind } from '../../../src/common/index.js';
import { InvalidCurrencyExponentError } from '../../../src/shared-kernel/domain/errors/currency/invalid-currency-exponent.error.js';
import { UnsupportedCurrencyError } from '../../../src/shared-kernel/domain/errors/currency/unsupported-currency.error.js';
import { Currency } from '../../../src/shared-kernel/domain/value-objects/currency.js';
import {
  DEFAULT_EXPONENT,
  DOP,
  USD,
  errorOf,
  valueOf,
} from './money.fixtures.js';

const UNSUPPORTED_CURRENCY_CODE = 'UNSUPPORTED_CURRENCY';
const INVALID_EXPONENT_CODE = 'INVALID_CURRENCY_EXPONENT';

describe('Currency.of', () => {
  it.each([USD, DOP])('of_SupportedCurrency%s_ReturnsCurrency', (code) => {
    const currency = valueOf(Currency.of(code, DEFAULT_EXPONENT));

    expect(currency.code).toBe(code);
    expect(currency.exponent).toBe(DEFAULT_EXPONENT);
  });

  it.each(['EUR', 'usd', 'Usd', '', 'USDX', ' USD'])(
    'of_UnsupportedCode"%s"_ReturnsUnsupportedCurrencyError',
    (code) => {
      const error = errorOf(Currency.of(code, DEFAULT_EXPONENT));

      expect(error).toBeInstanceOf(UnsupportedCurrencyError);
      expect(error.code).toBe(UNSUPPORTED_CURRENCY_CODE);
      expect(error.kind).toBe(ErrorKind.BusinessRule);
    },
  );

  it.each([USD, DOP])(
    'of_WrongExponentFor%s_ReturnsInvalidCurrencyExponentError',
    (code) => {
      for (const exponent of [0, 1, 3, -1, 2.5]) {
        const error = errorOf(Currency.of(code, exponent));

        expect(error).toBeInstanceOf(InvalidCurrencyExponentError);
        expect(error.code).toBe(INVALID_EXPONENT_CODE);
      }
    },
  );

  it('of_UnsupportedCodeAndWrongExponent_ReportsUnsupportedCurrencyFirst', () => {
    const error = errorOf(Currency.of('EUR', 99));

    expect(error).toBeInstanceOf(UnsupportedCurrencyError);
  });

  it('of_ErrorMessage_MentionsTheOffendingValues', () => {
    expect(errorOf(Currency.of('EUR', DEFAULT_EXPONENT)).message).toContain(
      'EUR',
    );

    const exponentError = errorOf(Currency.of(USD, 3));
    expect(exponentError.message).toContain('3');
    expect(exponentError.message).toContain(USD);
  });
});

describe('Currency.equals', () => {
  it('equals_SameCodeAndExponent_ReturnsTrue', () => {
    const first = valueOf(Currency.of(USD, DEFAULT_EXPONENT));
    const second = valueOf(Currency.of(USD, DEFAULT_EXPONENT));

    expect(first.equals(second)).toBe(true);
    expect(second.equals(first)).toBe(true);
  });

  it('equals_SameInstance_ReturnsTrue', () => {
    const currency = valueOf(Currency.of(DOP, DEFAULT_EXPONENT));

    expect(currency.equals(currency)).toBe(true);
  });

  it('equals_DifferentCodeSameExponent_ReturnsFalse', () => {
    const dollars = valueOf(Currency.of(USD, DEFAULT_EXPONENT));
    const pesos = valueOf(Currency.of(DOP, DEFAULT_EXPONENT));

    expect(dollars.equals(pesos)).toBe(false);
    expect(pesos.equals(dollars)).toBe(false);
  });
});
