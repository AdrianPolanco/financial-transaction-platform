import { BusinessRuleError } from '../../../../common/index.js';

export class InvalidCurrencyExponentError extends BusinessRuleError {
  constructor(exponent: number, code: string) {
    super(`Exponent "${exponent}" is not valid for currency "${code}"`, {
      code: 'INVALID_CURRENCY_EXPONENT',
    });
  }
}
