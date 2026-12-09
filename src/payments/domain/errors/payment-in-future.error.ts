import { BusinessRuleError } from '../../../common/index.js';

export class PaymentInFutureError extends BusinessRuleError {
  constructor(intendedDate: Date, currentDate: Date) {
    super(
      `The payment operation was intended for ${intendedDate.toISOString()}, 
        but it was processed at ${currentDate.toISOString()}.`,
      { code: 'PAYMENT_IN_FUTURE' },
    );
  }
}
