import { PaymentProvider } from '../../../shared-kernel/domain/types/payment-provider.type.js';
import { Money } from '../../../shared-kernel/domain/value-objects/money.js';

export interface PaymentGateway {
  readonly providerCode: PaymentProvider;

  create(
    req: CreatePaymentRequest,
    signal: AbortSignal,
  ): Promise<GatewayResult<CreatePaymentData>>;

  capture(
    req: CaptureRequest,
    signal: AbortSignal,
  ): Promise<GatewayResult<CaptureData>>;

  cancel(
    req: CancelRequest,
    signal: AbortSignal,
  ): Promise<GatewayResult<CancelData>>;

  retrieve(
    req: RetrieveRequest,
    signal: AbortSignal,
  ): Promise<GatewayResult<RetrieveData>>;
}

export const PAYMENT_GATEWAY = Symbol('PAYMENT_GATEWAY');

export type CreatePaymentRequest = { paymentId: string; amount: Money };
export type CaptureRequest = {
  paymentId: string;
  providerRef: string;
  amount: Money;
};
export type CancelRequest = { paymentId: string; providerRef: string };
/** `providerRef` es opcional: tras un UNCERTAIN en `create` no se llegó a recibir. */
export type RetrieveRequest = { paymentId: string; providerRef?: string };

export type CreatePaymentData = { providerRef: string };
export type CaptureData = { providerRef: string };
export type CancelData = { providerRef: string };
export type RetrieveData = {
  providerRef?: string;
  providerStatus?: 'AUTHORIZED' | 'CAPTURED' | 'CANCELLED' | 'FAILED';
};

export type GatewayResult<T> =
  | { kind: 'SUCCESS'; data: T }
  | { kind: 'REJECTED'; code: string; message: string }
  | { kind: 'UNCERTAIN'; reason: string }
  | { kind: 'RETRYABLE_ERROR'; reason: string };

export const PAYMENT_FAILURE_CODE = {
  CARD_DECLINED: 'CARD_DECLINED',
  INSUFFICIENT_FUNDS: 'INSUFFICIENT_FUNDS',
  EXPIRED_CARD: 'EXPIRED_CARD',
} as const;

export type PaymentFailureCode =
  (typeof PAYMENT_FAILURE_CODE)[keyof typeof PAYMENT_FAILURE_CODE];
