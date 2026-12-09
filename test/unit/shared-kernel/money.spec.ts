import { ErrorKind } from '../../../src/common/index.js';
import { CurrencyMismatchError } from '../../../src/shared-kernel/domain/errors/money/currency-mismatch.error.js';
import { InsufficientAmountError } from '../../../src/shared-kernel/domain/errors/money/insufficient-amount.error.js';
import { InvalidDecimalStringError } from '../../../src/shared-kernel/domain/errors/money/invalid-decimal-string.error.js';
import { NegativeAmountMinorError } from '../../../src/shared-kernel/domain/errors/money/negative-amount.error.js';
import { Money } from '../../../src/shared-kernel/domain/value-objects/money.js';
import {
  DOP,
  USD,
  currencyOf,
  dop,
  errorOf,
  usd,
  valueOf,
} from './money.fixtures.js';

const BEYOND_MAX_SAFE_INTEGER = 12345678901234567890n;
const NEGATIVE_AMOUNT_CODE = 'NEGATIVE_AMOUNT';
const MISMATCH_CODE = 'DIFFERENT_CURRENCIES_OPERATION';
const INSUFFICIENT_CODE = 'INSUFFICIENT_AMOUNT';
const INVALID_DECIMAL_CODE = 'INVALID_DECIMAL_STRING';

describe('Money.of', () => {
  it.each([0n, 1n, 1050n, BEYOND_MAX_SAFE_INTEGER])(
    'of_NonNegativeAmount%s_ReturnsMoney',
    (amount) => {
      const money = valueOf(Money.of(amount, currencyOf(USD)));

      expect(money.amount_minor).toBe(amount);
      expect(money.currency.code).toBe(USD);
    },
  );

  it.each([-1n, -1050n, -BEYOND_MAX_SAFE_INTEGER])(
    'of_NegativeAmount%s_ReturnsNegativeAmountError',
    (amount) => {
      const error = errorOf(Money.of(amount, currencyOf(USD)));

      expect(error).toBeInstanceOf(NegativeAmountMinorError);
      expect(error.code).toBe(NEGATIVE_AMOUNT_CODE);
      expect(error.kind).toBe(ErrorKind.BusinessRule);
    },
  );
});

describe('Money.add', () => {
  it('add_SameCurrency_SumsTheAmounts', () => {
    const sum = valueOf(usd(1050n).add(usd(5n)));

    expect(sum.amount_minor).toBe(1055n);
    expect(sum.currency.code).toBe(USD);
  });

  it('add_SameCurrency_KeepsTheCurrencyOfTheReceiver', () => {
    const receiver = usd(100n);

    const sum = valueOf(receiver.add(usd(50n)));

    expect(sum.currency).toBe(receiver.currency);
  });

  it('add_Zero_ReturnsAnEqualMoney', () => {
    const original = usd(1050n);

    const sum = valueOf(original.add(usd(0n)));

    expect(sum.equals(original)).toBe(true);
  });

  it('add_Operands_AreCommutative', () => {
    const left = valueOf(usd(300n).add(usd(45n)));
    const right = valueOf(usd(45n).add(usd(300n)));

    expect(left.equals(right)).toBe(true);
  });

  it('add_BeyondMaxSafeInteger_KeepsEveryDigit', () => {
    const sum = valueOf(usd(BEYOND_MAX_SAFE_INTEGER).add(usd(1n)));

    expect(sum.amount_minor).toBe(BEYOND_MAX_SAFE_INTEGER + 1n);
  });

  it('add_Result_DoesNotMutateTheOperands', () => {
    const first = usd(100n);
    const second = usd(50n);

    const sum = valueOf(first.add(second));

    expect(sum).not.toBe(first);
    expect(first.amount_minor).toBe(100n);
    expect(second.amount_minor).toBe(50n);
  });

  it('add_DifferentCurrencies_ReturnsCurrencyMismatchError', () => {
    const error = errorOf(usd(100n).add(dop(100n)));

    expect(error).toBeInstanceOf(CurrencyMismatchError);
    expect(error.code).toBe(MISMATCH_CODE);
    expect(error.kind).toBe(ErrorKind.BusinessRule);
    expect(error.message).toContain(USD);
    expect(error.message).toContain(DOP);
  });

  it('add_DifferentCurrenciesInReverseOrder_ReturnsCurrencyMismatchError', () => {
    const error = errorOf(dop(100n).add(usd(100n)));

    expect(error).toBeInstanceOf(CurrencyMismatchError);
  });
});

describe('Money.subtract', () => {
  it('subtract_SameCurrency_SubtractsTheAmounts', () => {
    const difference = valueOf(usd(1050n).subtract(usd(50n)));

    expect(difference.amount_minor).toBe(1000n);
    expect(difference.currency.code).toBe(USD);
  });

  it('subtract_EqualAmounts_ReturnsZero', () => {
    const difference = valueOf(usd(500n).subtract(usd(500n)));

    expect(difference.isZero()).toBe(true);
  });

  it('subtract_MoreThanTheBalance_ReturnsInsufficientAmountError', () => {
    const error = errorOf(usd(100n).subtract(usd(101n)));

    expect(error).toBeInstanceOf(InsufficientAmountError);
    expect(error.code).toBe(INSUFFICIENT_CODE);
    expect(error.kind).toBe(ErrorKind.BusinessRule);
  });

  it('subtract_MoreThanTheBalance_MessageNamesBalanceAndDeduction', () => {
    const error = errorOf(usd(100n).subtract(usd(250n)));

    expect(error.message).toContain('1.00 USD');
    expect(error.message).toContain('2.50 USD');
  });

  it('subtract_OneMinorUnitMoreThanTheBalance_ReturnsInsufficientAmountError', () => {
    expect(errorOf(usd(100n).subtract(usd(101n)))).toBeInstanceOf(
      InsufficientAmountError,
    );
    expect(valueOf(usd(100n).subtract(usd(100n))).isZero()).toBe(true);
  });

  it('subtract_DifferentCurrencies_ReturnsCurrencyMismatchError', () => {
    const error = errorOf(usd(500n).subtract(dop(100n)));

    expect(error).toBeInstanceOf(CurrencyMismatchError);
    expect(error.code).toBe(MISMATCH_CODE);
  });

  it('subtract_DifferentCurrenciesAndInsufficient_ReportsTheMismatchFirst', () => {
    const error = errorOf(usd(1n).subtract(dop(100n)));

    expect(error).toBeInstanceOf(CurrencyMismatchError);
  });

  it('subtract_Result_DoesNotMutateTheOperands', () => {
    const balance = usd(1000n);
    const charge = usd(400n);

    valueOf(balance.subtract(charge));

    expect(balance.amount_minor).toBe(1000n);
    expect(charge.amount_minor).toBe(400n);
  });

  it('subtract_AfterAdd_RestoresTheOriginal', () => {
    const original = usd(1050n);
    const fee = usd(75n);

    const restored = valueOf(valueOf(original.add(fee)).subtract(fee));

    expect(restored.equals(original)).toBe(true);
  });
});

describe('Money.isZero / isNegative', () => {
  it('isZero_ZeroAmount_ReturnsTrue', () => {
    expect(usd(0n).isZero()).toBe(true);
  });

  it('isZero_PositiveAmount_ReturnsFalse', () => {
    expect(usd(1n).isZero()).toBe(false);
  });

  it.each([0n, 1n, BEYOND_MAX_SAFE_INTEGER])(
    'isNegative_ValidAmount%s_ReturnsFalse',
    (amount) => {
      expect(usd(amount).isNegative()).toBe(false);
    },
  );
});

describe('Money.equals', () => {
  it('equals_SameAmountAndCurrency_ReturnsTrue', () => {
    expect(usd(1050n).equals(usd(1050n))).toBe(true);
  });

  it('equals_SameInstance_ReturnsTrue', () => {
    const money = usd(1050n);

    expect(money.equals(money)).toBe(true);
  });

  it('equals_DifferentAmount_ReturnsFalse', () => {
    expect(usd(1050n).equals(usd(1051n))).toBe(false);
  });

  it('equals_SameAmountDifferentCurrency_ReturnsFalse', () => {
    expect(usd(1050n).equals(dop(1050n))).toBe(false);
    expect(dop(1050n).equals(usd(1050n))).toBe(false);
  });
});

describe('Money.fromDecimalString', () => {
  const currency = currencyOf(USD);

  it.each([
    ['10.50', 1050n],
    ['10.5', 1050n],
    ['10', 1000n],
    ['0.05', 5n],
    ['0', 0n],
    ['0.00', 0n],
    ['138574.54', 13857454n],
    ['123456789012345678.90', BEYOND_MAX_SAFE_INTEGER],
  ])('fromDecimalString_Text%s_ScalesTo%sMinorUnits', (text, expected) => {
    const money = valueOf(Money.fromDecimalString(text, currency));

    expect(money.amount_minor).toBe(expected);
    expect(money.currency.equals(currency)).toBe(true);
  });

  it.each(['abc', '', '1.', '.5', '1,5', '1.2.3', ' 10 ', '10a', '1e3', '--5'])(
    'fromDecimalString_MalformedText"%s"_ReturnsInvalidDecimalStringError',
    (text) => {
      const error = errorOf(Money.fromDecimalString(text, currency));

      expect(error).toBeInstanceOf(InvalidDecimalStringError);
      expect(error.code).toBe(INVALID_DECIMAL_CODE);
      expect(error.kind).toBe(ErrorKind.Validation);
      expect(error.message).toContain(text);
    },
  );

  it('fromDecimalString_MoreDecimalsThanTheExponent_ReturnsInvalidDecimalStringError', () => {
    const error = errorOf(Money.fromDecimalString('10.555', currency));

    expect(error).toBeInstanceOf(InvalidDecimalStringError);
  });

  it.each(['-5', '-0.01', '-10.50'])(
    'fromDecimalString_NegativeText%s_ReturnsNegativeAmountError',
    (text) => {
      const error = errorOf(Money.fromDecimalString(text, currency));

      expect(error).toBeInstanceOf(NegativeAmountMinorError);
      expect(error.code).toBe(NEGATIVE_AMOUNT_CODE);
    },
  );

  it.each([0n, 5n, 99n, 100n, 1050n, 13857454n, BEYOND_MAX_SAFE_INTEGER])(
    'fromDecimalString_ToDecimalStringOutput%s_RoundTrips',
    (amount) => {
      const original = usd(amount);

      const parsed = valueOf(
        Money.fromDecimalString(original.toDecimalString(), currency),
      );

      expect(parsed.equals(original)).toBe(true);
    },
  );
});

describe('Money.toDecimalString', () => {
  it.each([
    [13857454n, '138574.54'],
    [1050n, '10.50'],
    [100n, '1.00'],
    [99n, '0.99'],
    [5n, '0.05'],
    [0n, '0.00'],
  ])('toDecimalString_Amount%s_Returns%s', (amount, expected) => {
    expect(usd(amount).toDecimalString()).toBe(expected);
  });

  it('toDecimalString_AmountBeyondMaxSafeInteger_KeepsEveryDigit', () => {
    expect(usd(BEYOND_MAX_SAFE_INTEGER).toDecimalString()).toBe(
      '123456789012345678.90',
    );
  });

  it('toDecimalString_DopAmount_UsesTheSameFormat', () => {
    expect(dop(25050n).toDecimalString()).toBe('250.50');
  });

  it('toDecimalString_AfterAdd_FormatsTheSum', () => {
    const sum = valueOf(usd(1050n).add(usd(5n)));

    expect(sum.toDecimalString()).toBe('10.55');
  });

  it('toDecimalString_AfterSubtract_FormatsTheDifference', () => {
    const difference = valueOf(usd(1050n).subtract(usd(1049n)));

    expect(difference.toDecimalString()).toBe('0.01');
  });
});
