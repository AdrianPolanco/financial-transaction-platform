import { BusinessRuleError } from '../../../../common/index.js';

export class InvalidCurrencyExponentError extends BusinessRuleError {
  constructor(code: string) {
    super(`Exponent is not valid for currency "${code}"`, {
      code: 'INVALID_CURRENCY_EXPONENT',
    });
  }
}
