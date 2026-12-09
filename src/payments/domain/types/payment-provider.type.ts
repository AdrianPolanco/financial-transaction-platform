/**
 * Proveedor que procesa el pago. Solo el tipo: la implementación vive en
 * `gateway/infrastructure/` (fake/ y stripe/). Coincide con la columna
 * `payments.provider` (texto, p. ej. `stripe`).
 */
export const PAYMENT_PROVIDER = {
  FAKE: 'fake',
  STRIPE: 'stripe',
} as const;

export type PaymentProvider = 'fake' | 'stripe';
