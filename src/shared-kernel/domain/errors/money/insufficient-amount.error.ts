import { BusinessRuleError } from '../../../../common/index.js';
import { Money } from '../../value-objects/money.js';

export class InsufficientAmountError extends BusinessRuleError {
  constructor(balance: Money, deduction: Money) {
    super(
      `The balance ${balance.toDecimalString()} ${balance.currency.code} is not enough to deduct ${deduction.toDecimalString()} ${deduction.currency.code}.`,
      { code: 'INSUFFICIENT_AMOUNT' },
    );
  }
}
