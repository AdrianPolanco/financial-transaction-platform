/** Códigos estables de los errores del módulo de pagos. */
export const PAYMENT_ERROR_CODE = {
  ALREADY_EXISTS: 'PAYMENT_ALREADY_EXISTS',
  UPDATE_CONFLICT: 'PAYMENT_UPDATE_CONFLICT',
  INVALID_VERSION: 'PAYMENT_INVALID_VERSION',
} as const;

export const PAYMENT_ERROR_MESSAGE = {
  ALREADY_EXISTS: 'This payment already exists.',
  UPDATE_CONFLICT:
    'The payment does not exist or was changed by someone else (stale version).',
} as const;
