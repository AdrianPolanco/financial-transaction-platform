import { BusinessRuleError } from '../../../../common/index.js';

export class UnsupportedCurrencyError extends BusinessRuleError {
  constructor(code: string) {
    super(`Currency "${code}" is not supported`, {
      code: 'UNSUPPORTED_CURRENCY',
    });
  }
}
