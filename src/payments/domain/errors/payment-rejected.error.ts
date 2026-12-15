import { BusinessRuleError } from '../../../common/index.js';
import {
  PAYMENT_ERROR_CODE,
  PAYMENT_ERROR_MESSAGE,
} from '../constants/payment-error.constant.js';

/** El proveedor rechazó la operación; el motivo viaja en el mensaje. */
export class PaymentRejectedError extends BusinessRuleError {
  constructor(message: string = PAYMENT_ERROR_MESSAGE.REJECTED) {
    super(message, { code: PAYMENT_ERROR_CODE.REJECTED });
  }
}
