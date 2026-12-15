import { NotFoundError } from '../../../common/index.js';
import {
  PAYMENT_ERROR_CODE,
  PAYMENT_ERROR_MESSAGE,
} from '../constants/payment-error.constant.js';

/** No existe un pago con ese id. */
export class PaymentNotFoundError extends NotFoundError {
  constructor(message: string = PAYMENT_ERROR_MESSAGE.NOT_FOUND) {
    super(message, { code: PAYMENT_ERROR_CODE.NOT_FOUND });
  }
}
