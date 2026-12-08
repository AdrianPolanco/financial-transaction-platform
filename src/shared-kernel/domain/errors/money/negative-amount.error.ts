import { BusinessRuleError } from '../../../../common/index.js';

export class NegativeAmountMinorError extends BusinessRuleError {
  constructor(amount_minor: bigint) {
    super(
      `Invalid amount: "${amount_minor}". The amount must be equal or greater than 0.`,
      { code: 'NEGATIVE_AMOUNT' },
    );
  }
}
