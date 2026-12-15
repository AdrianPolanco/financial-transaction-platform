import { z } from 'zod';
import { CURRENCY_IDS } from '../../shared-kernel/domain/value-objects/currency.js';
import type { PaymentId } from '../domain/types/payment-id.type.js';

/** Decimal en texto ("10.50"): un `number` perdería precisión con importes grandes. */
const DECIMAL_AMOUNT = /^\d+(\.\d+)?$/;

const amountSchema = z
  .string()
  .regex(DECIMAL_AMOUNT, 'Must be a positive decimal string, e.g. "10.50".');

// La moneda sale de la misma tabla que usa el dominio (`CURRENCY_IDS`).
const currencySchema = z.enum(CURRENCY_IDS);

// `strictObject` rechaza campos desconocidos (el equivalente a forbidNonWhitelisted).
export const createPaymentSchema = z.strictObject({
  amount: amountSchema,
  currencyId: currencySchema,
});
export type CreatePaymentBody = z.infer<typeof createPaymentSchema>;

export const capturePaymentSchema = z.strictObject({
  amount: amountSchema,
  currencyId: currencySchema,
});
export type CapturePaymentBody = z.infer<typeof capturePaymentSchema>;

export const paymentIdSchema = z.uuid().transform(
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  (id) => id as PaymentId,
);
