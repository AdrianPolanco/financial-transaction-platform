import { BusinessRuleError } from '../../../common/index.js';
import { PAYMENT_ERROR_CODE } from '../constants/payment-error.constant.js';

export class InvalidPaymentVersionError extends BusinessRuleError {
  constructor(version: number) {
    super(
      `The payment version must be a non-negative integer, but it was ${String(version)}.`,
      { code: PAYMENT_ERROR_CODE.INVALID_VERSION },
    );
  }
}
