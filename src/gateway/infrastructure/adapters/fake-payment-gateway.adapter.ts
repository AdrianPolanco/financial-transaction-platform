/* oxlint-disable */
import { Injectable } from '@nestjs/common';
import {
  CancelData,
  CancelRequest,
  CaptureData,
  CaptureRequest,
  CreatePaymentData,
  CreatePaymentRequest,
  GatewayResult,
  PaymentGateway,
  RetrieveData,
  RetrieveRequest,
} from '../../application/ports/payment-gateway.port.js';
import {
  type FakeGatewayConfig,
  PROVIDER_OUTCOME,
} from '../../../configuration/validation/schemas/index.js';
import { Money } from '../../../shared-kernel/domain/value-objects/money.js';
import type { IdGenerator } from '../../../shared-kernel/application/ports/id-generator.port.js';
import { ProviderRefId } from '../../domain/provider-ref-id.type.js';
import { setTimeout as sleep } from 'node:timers/promises';
import { PAYMENT_PROVIDER } from '../../../shared-kernel/domain/types/payment-provider.type.js';

type FakePayment = {
  providerRef: string;
  status: 'AUTHORIZED' | 'CAPTURED' | 'CANCELLED' | 'FAILED';
  authorizedAmount: Money;
  capturedAmount?: Money;
};

@Injectable()
export class FakePaymentGateway implements PaymentGateway {
  readonly providerCode = 'fake';
  private readonly payments: Map<string, FakePayment>;

  constructor(
    private readonly config: FakeGatewayConfig,
    private readonly idGenerator: IdGenerator<ProviderRefId>,
  ) {
    // Se comprueba una vez y al construir: así ningún `catch` de las
    // operaciones puede convertirlo en un resultado reintentable.
    if (config?.provider !== PAYMENT_PROVIDER.FAKE) {
      throw new Error(
        `The gateway provider ${PAYMENT_PROVIDER.FAKE} is disabled.`,
      );
    }

    this.payments = new Map();
  }

  async create(
    req: CreatePaymentRequest,
    signal: AbortSignal,
  ): Promise<GatewayResult<CreatePaymentData>> {
    try {
      await this.latency(signal, this.config.creation.latencyInMs);

      const key = `${req.paymentId}:payment`;

      const alreadyExistingPayment = this.payments.get(key);

      if (
        alreadyExistingPayment &&
        alreadyExistingPayment.status === 'AUTHORIZED' &&
        alreadyExistingPayment.authorizedAmount.equals(req.amount)
      ) {
        return {
          kind: 'SUCCESS',
          data: { providerRef: alreadyExistingPayment.providerRef },
        };
      }

      if (
        alreadyExistingPayment &&
        alreadyExistingPayment.status === 'AUTHORIZED' &&
        !alreadyExistingPayment.authorizedAmount.equals(req.amount)
      ) {
        return {
          kind: 'REJECTED',
          code: 'CONFLICT_WITH_PAYMENT',
          message: `There is already a conflicting payment with this ID`,
        };
      }

      if (
        alreadyExistingPayment &&
        alreadyExistingPayment.status !== 'AUTHORIZED'
      ) {
        return {
          kind: 'REJECTED',
          code: 'PAYMENT_STATUS_CHANGED',
          message: `This payment has already changed its state from AUTHORIZED.`,
        };
      }

      signal.throwIfAborted();
      const providerRef = `fake_pi_${this.idGenerator.next()}`;

      if (this.config.creation.outcome === 'RETRYABLE_ERROR') {
        return { kind: 'RETRYABLE_ERROR', reason: 'NETWORK_FAILURE' };
      }

      if (this.config.creation.outcome === 'REJECTED') {
        return {
          kind: 'REJECTED',
          code: 'CARD_DECLINED',
          message: 'The card has been declined',
        };
      }

      this.payments.set(key, {
        providerRef,
        status: 'AUTHORIZED',
        authorizedAmount: req.amount,
      });

      if (this.config.creation.outcome === 'UNCERTAIN') {
        await this.latency(signal, this.config.creation.latencyInMs);
        return { kind: 'UNCERTAIN', reason: 'The request timed out' };
      }

      return { kind: 'SUCCESS', data: { providerRef } };
    } catch (error) {
      if (signal.aborted) {
        return { kind: 'UNCERTAIN', reason: 'Operation interrupted' };
      }

      throw error;
    }
  }

  async capture(
    req: CaptureRequest,
    signal: AbortSignal,
  ): Promise<GatewayResult<CaptureData>> {
    try {
      const key = `${req.paymentId}:payment`;
      const existingPayment = this.payments.get(key);

      const res = this.validateCapture(
        existingPayment,
        req.amount,
        req.providerRef,
      );

      if (res) {
        return res;
      }

      if (this.config.capture.outcome === 'RETRYABLE_ERROR') {
        return { kind: 'RETRYABLE_ERROR', reason: 'NETWORK_FAILURE' };
      }

      if (this.config.capture.outcome === 'REJECTED') {
        return {
          kind: 'REJECTED',
          code: 'INSUFFICIENT_FUNDS',
          message: 'The payment method has not enough funds.',
        };
      }

      this.payments.set(key, {
        ...existingPayment!,
        capturedAmount: req.amount,
        status: 'CAPTURED',
      });

      if (this.config.capture.outcome === 'UNCERTAIN') {
        await this.latency(signal, this.config.capture.latencyInMs);
        return { kind: 'UNCERTAIN', reason: 'The request timed out' };
      }

      await this.latency(signal, this.config.capture.latencyInMs);

      return {
        kind: 'SUCCESS',
        data: { providerRef: existingPayment?.providerRef! },
      };
    } catch (error) {
      if (signal.aborted) {
        return { kind: 'UNCERTAIN', reason: 'Operation interrupted' };
      }

      throw error;
    }
  }

  async cancel(
    req: CancelRequest,
    signal: AbortSignal,
  ): Promise<GatewayResult<CancelData>> {
    try {
      // Si ya viene abortado no se envió nada, así que no se aplica nada.
      signal.throwIfAborted();

      const result = this.applyCancel(req);

      await this.latency(signal, this.config.cancel.latencyInMs);

      return result;
    } catch (error) {
      if (signal.aborted) {
        return { kind: 'UNCERTAIN', reason: 'Operation interrupted' };
      }

      throw error;
    }
  }

  async retrieve(
    req: RetrieveRequest,
    signal: AbortSignal,
  ): Promise<GatewayResult<RetrieveData>> {
    try {
      await this.latency(signal, this.config.retrieve.latencyInMs);

      const payment = this.findByPaymentId(req.paymentId);

      const ref = req.providerRef;
      if (!payment || (ref !== undefined && payment.providerRef !== ref)) {
        return { kind: 'SUCCESS', data: {} };
      }

      return {
        kind: 'SUCCESS',
        data: {
          providerRef: payment.providerRef,
          providerStatus: payment.providerStatus,
        },
      };
    } catch (error) {
      if (signal.aborted) {
        return { kind: 'UNCERTAIN', reason: 'Operation interrupted' };
      }

      throw error;
    }
  }

  /**
   * Solo del fake, para inspeccionar en tests lo que "el proveedor" guardó.
   * No es parte del puerto: tras un UNCERTAIN no hay providerRef que consultar.
   */
  findByPaymentId(paymentId: string): RetrieveData | undefined {
    const payment = this.payments.get(`${paymentId}:payment`);

    if (payment) {
      return {
        providerRef: payment.providerRef,
        providerStatus: payment.status,
      };
    }

    return undefined;
  }

  private validateCapture(
    payment: FakePayment | undefined,
    amount: Money,
    providerRef: string,
  ): GatewayResult<CaptureData> | undefined {
    // 1. Existencia
    if (!payment || payment.providerRef !== providerRef) {
      return {
        kind: 'REJECTED',
        code: 'NOT_EXISTING_PAYMENT',
        message: 'An authorized payment is required in order to capture it.',
      };
    }

    // 2. Idempotencia: ya fue capturado con el mismo importe
    const isRetry =
      payment.status === 'CAPTURED' && payment.capturedAmount?.equals(amount);

    if (isRetry) {
      return {
        kind: 'SUCCESS',
        data: { providerRef: payment.providerRef },
      };
    }

    // 3. Conflicto: ya fue capturado con otro importe
    const isConflict =
      payment.status === 'CAPTURED' &&
      payment.capturedAmount &&
      !payment.capturedAmount.equals(amount);

    if (isConflict) {
      return {
        kind: 'REJECTED',
        code: 'PAYMENT_CAPTURE_CONFLICT',
        message: 'The payment was already captured with a different amount.',
      };
    }

    // 4. Moneda
    if (!payment.authorizedAmount.currency.equals(amount.currency)) {
      return {
        kind: 'REJECTED',
        code: 'CAPTURED_IN_OTHER_CURRENCY',
        message: `The intended capture was in ${amount.currency.code} while the authorized amount was in ${payment.authorizedAmount.currency.code}.`,
      };
    }

    // 5. Importe máximo autorizado
    if (amount.amount_minor > payment.authorizedAmount.amount_minor) {
      return {
        kind: 'REJECTED',
        code: 'CAPTURE_GREATER_THAN_AUTHORIZED',
        message: 'The intended capture was greater than authorized amount.',
      };
    }

    // 6. Estado
    if (payment.status !== 'AUTHORIZED') {
      return {
        kind: 'REJECTED',
        code: 'NOT_CAPTURABLE',
        message: 'This payment was already processed.',
      };
    }

    return undefined;
  }

  private applyCancel(req: CancelRequest): GatewayResult<CancelData> {
    const key = `${req.paymentId}:payment`;
    const payment = this.payments.get(key);

    if (!payment || payment.providerRef !== req.providerRef) {
      return {
        kind: 'REJECTED',
        code: 'NOT_EXISTING_PAYMENT',
        message: 'An authorized payment is required in order to cancel it.',
      };
    }

    const success: GatewayResult<CancelData> = {
      kind: 'SUCCESS',
      data: { providerRef: payment.providerRef },
    };

    if (payment.status === 'CANCELLED') {
      return success;
    }

    if (payment.status !== 'AUTHORIZED') {
      return {
        kind: 'REJECTED',
        code: 'NOT_CANCELLABLE',
        message: 'This payment was already processed.',
      };
    }

    const { outcome } = this.config.cancel;

    if (outcome === PROVIDER_OUTCOME.RETRYABLE_ERROR) {
      return { kind: 'RETRYABLE_ERROR', reason: 'NETWORK_FAILURE' };
    }

    if (outcome === PROVIDER_OUTCOME.REJECTED) {
      return {
        kind: 'REJECTED',
        code: 'CANCEL_REJECTED',
        message: 'The provider rejected the cancellation.',
      };
    }

    this.payments.set(key, { ...payment, status: 'CANCELLED' });

    if (outcome === PROVIDER_OUTCOME.UNCERTAIN) {
      return { kind: 'UNCERTAIN', reason: 'The request timed out' };
    }

    return success;
  }

  private async latency(signal: AbortSignal, latencyInMs: number) {
    signal.throwIfAborted();
    await sleep(latencyInMs, undefined, { signal });
    signal.throwIfAborted();
  }
}
