import { Money } from '../../../shared-kernel/domain/value-objects/money.js';

export interface PaymentGateway {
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
  ): Promise<GatewayResult<CancelData>>;
}

export const PAYMENT_GATEWAY = Symbol('PAYMENT_GATEWAY');

export type CreatePaymentRequest = { paymentId: string; amount: Money };
export type CaptureRequest = {
  paymentId: string;
  providerRef: string;
  amount: Money;
};
export type CancelRequest = { paymentId: string; providerRef: string };
export type RetrieveRequest = { paymentId: string; providerRef: string };

export type CreatePaymentData = { providerRef: string };
export type CaptureData = { providerRef: string };
export type CancelData = { providerRef: string };
export type RetrieveData = {
  providerRef: string;
  providerStatus: 'AUTHORIZED' | 'CAPTURED' | 'CANCELLED' | 'FAILED';
};

export type GatewayResult<T> =
  | { kind: 'SUCCESS'; data: T }
  | { kind: 'REJECTED'; code: string; message: string }
  | { kind: 'UNCERTAIN'; reason: string }
  | { kind: 'RETRYABLE_ERROR'; reason: string };
