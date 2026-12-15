import { ConflictError } from '../../../common/index.js';
import {
  PAYMENT_ERROR_CODE,
  PAYMENT_ERROR_MESSAGE,
} from '../constants/payment-error.constant.js';

/** El estado actual del pago no admite la operación pedida (p. ej. capturar uno cancelado). */
export class InvalidPaymentTransitionError extends ConflictError {
  constructor(message: string = PAYMENT_ERROR_MESSAGE.INVALID_TRANSITION) {
    super(message, { code: PAYMENT_ERROR_CODE.INVALID_TRANSITION });
  }
}
