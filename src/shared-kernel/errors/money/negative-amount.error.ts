import { BusinessRuleError } from '../../../common/index.js';

export class NegativeAmountError extends BusinessRuleError {
  constructor(amount: bigint) {
    super(
      `Invalid amount: "${amount}". The amount must be equal or greater than 0.`,
      { code: 'NEGATIVE_AMOUNT' },
    );
  }
}
