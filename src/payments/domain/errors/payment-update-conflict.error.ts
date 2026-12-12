import { ConflictError } from '../../../common/index.js';
import {
  PAYMENT_ERROR_CODE,
  PAYMENT_ERROR_MESSAGE,
} from '../constants/payment-error.constant.js';

/** `update` no escribió: la versión no coincide o el pago no existe (no se distinguen). */
export class PaymentUpdateConflictError extends ConflictError {
  constructor() {
    super(PAYMENT_ERROR_MESSAGE.UPDATE_CONFLICT, {
      code: PAYMENT_ERROR_CODE.UPDATE_CONFLICT,
    });
  }
}
