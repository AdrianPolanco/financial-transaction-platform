import {
  Currency,
  CURRENCY_IDS,
} from '../../../src/shared-kernel/domain/value-objects/currency.js';
import { DEFAULT_EXPONENT, DOP, USD, valueOf } from './money.fixtures.js';

describe('Currency.of', () => {
  it.each([CURRENCY_IDS.USD, CURRENCY_IDS.DOP])(
    'of_SupportedCurrency%s_ReturnsCurrency',
    (code) => {
      const currency = valueOf(Currency.of(code));

      expect(currency.code).toBe(code);
      expect(currency.exponent).toBe(DEFAULT_EXPONENT);
    },
  );
});

describe('Currency.equals', () => {
  it('equals_SameCodeAndExponent_ReturnsTrue', () => {
    const first = valueOf(Currency.of(USD));
    const second = valueOf(Currency.of(USD));

    expect(first.equals(second)).toBe(true);
    expect(second.equals(first)).toBe(true);
  });

  it('equals_SameInstance_ReturnsTrue', () => {
    const currency = valueOf(Currency.of(DOP));

    expect(currency.equals(currency)).toBe(true);
  });

  it('equals_DifferentCodeSameExponent_ReturnsFalse', () => {
    const dollars = valueOf(Currency.of(USD));
    const pesos = valueOf(Currency.of(DOP));

    expect(dollars.equals(pesos)).toBe(false);
    expect(pesos.equals(dollars)).toBe(false);
  });
});
