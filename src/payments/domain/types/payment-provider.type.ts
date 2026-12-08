/**
 * Proveedor que procesa el pago. Solo el tipo: la implementación vive en
 * `gateway/infrastructure/` (fake/ y stripe/). Coincide con la columna
 * `payments.provider` (texto, p. ej. `stripe`).
 */
export type PaymentProvider = 'fake' | 'stripe';
