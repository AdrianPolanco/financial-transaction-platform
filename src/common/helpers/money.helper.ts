import type { Result } from '../index.js';
import {
  Currency,
  CurrencyId,
} from '../../shared-kernel/domain/value-objects/currency.js';
import { Money } from '../../shared-kernel/domain/value-objects/money.js';

/** Valida moneda e importe a la vez; el `Err` conserva el motivo concreto. */
export function parseMoney(
  currencyId: CurrencyId,
  amount: string,
): Result<Money> {
  return Currency.of(currencyId).andThen((currency) =>
    Money.fromDecimalString(amount, currency),
  );
}
