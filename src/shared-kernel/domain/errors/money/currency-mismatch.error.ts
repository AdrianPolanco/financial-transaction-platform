import { BusinessRuleError } from '../../../../common/index.js';
import { Money } from '../../value-objects/money.js';

export class CurrencyMismatchError extends BusinessRuleError {
  constructor(first: Money, second: Money) {
    super(
      `Operations between different currencies are not supported. First currency was "${first.currency.code}" with exponent "${first.currency.exponent}" and second currency was "${second.currency.code}" with exponent "${second.currency.exponent}".`,
      { code: 'DIFFERENT_CURRENCIES_OPERATION' },
    );
  }
}
