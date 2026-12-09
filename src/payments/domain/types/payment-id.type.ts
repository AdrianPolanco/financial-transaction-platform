declare const PAYMENT_ID_BRAND: unique symbol;

/**
 * Identificador de un pago (UUID v7). La marca evita pasar por error el id de
 * otra entidad (un reembolso, una cuenta) donde se espera el de un pago.
 */
export type PaymentId = string & { readonly [PAYMENT_ID_BRAND]: true };
