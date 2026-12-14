import { ProviderOutcome } from '../../../configuration/validation/schemas/index.js';

/**
 * Además de lo que responde el proveedor, un caso de uso puede cortar antes:
 * entrada inválida, pago inexistente o una transición que el dominio no admite.
 */
export const PAYMENT_USE_CASE_OUTCOME = {
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  NOT_FOUND: 'NOT_FOUND',
  INVALID_TRANSITION: 'INVALID_TRANSITION',
} as const;

export type PaymentUseCaseOutcome =
  | ProviderOutcome
  | (typeof PAYMENT_USE_CASE_OUTCOME)[keyof typeof PAYMENT_USE_CASE_OUTCOME];
