/** Códigos estables de los errores del módulo de pagos. */
export const PAYMENT_ERROR_CODE = {
  ALREADY_EXISTS: 'PAYMENT_ALREADY_EXISTS',
  UPDATE_CONFLICT: 'PAYMENT_UPDATE_CONFLICT',
  INVALID_VERSION: 'PAYMENT_INVALID_VERSION',
  NOT_FOUND: 'PAYMENT_NOT_FOUND',
  INVALID_TRANSITION: 'PAYMENT_INVALID_TRANSITION',
  REJECTED: 'PAYMENT_REJECTED',
} as const;

export const PAYMENT_ERROR_MESSAGE = {
  ALREADY_EXISTS: 'This payment already exists.',
  UPDATE_CONFLICT:
    'The payment does not exist or was changed by someone else (stale version).',
  NOT_FOUND: 'The payment was not found.',
  INVALID_TRANSITION:
    'The payment cannot move to that state from its current one.',
  REJECTED: 'The payment was rejected by the provider.',
} as const;
