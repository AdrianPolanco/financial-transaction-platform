import { ConflictError } from '../../../common/index.js';
import {
  PAYMENT_ERROR_CODE,
  PAYMENT_ERROR_MESSAGE,
} from '../constants/payment-error.constant.js';

export class PaymentAlreadyExistsError extends ConflictError {
  constructor() {
    super(PAYMENT_ERROR_MESSAGE.ALREADY_EXISTS, {
      code: PAYMENT_ERROR_CODE.ALREADY_EXISTS,
    });
  }
}
