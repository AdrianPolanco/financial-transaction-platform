/**
 * Motivo por el que el proveedor RECHAZÓ el pago (estado FAILED).
 *
 * Son códigos del dominio, no los del proveedor: el adaptador de cada gateway
 * traduce los suyos a esta lista para que el SDK no se filtre al dominio.
 *
 * Un timeout o un resultado incierto NO es un fallo: deja el pago en UNKNOWN y
 * no lleva failure_code. Coincide con la columna `payments.failure_code`
 * (NULL mientras el pago no esté FAILED).
 */
export type PaymentFailureCode =
  | 'CARD_DECLINED'
  | 'INSUFFICIENT_FUNDS'
  | 'EXPIRED_CARD'
  | 'AUTHENTICATION_FAILED'
  | 'FRAUD_SUSPECTED';
