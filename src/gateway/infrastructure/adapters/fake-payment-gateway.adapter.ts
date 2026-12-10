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
import { type FakeGatewayConfig } from '../../../configuration/validation/schemas/index.js';
import { Money } from '../../../shared-kernel/domain/value-objects/money.js';
import type { IdGenerator } from '../../../shared-kernel/application/ports/id-generator.port.js';
import { ProviderRefId } from '../../domain/provider-ref-id.type.js';
import { setTimeout as sleep } from 'node:timers/promises';
import { PAYMENT_PROVIDER } from '../../../payments/domain/types/payment-provider.type.js';

@Injectable()
export class FakePaymentGateway implements PaymentGateway {
  private readonly payments: Map<
    string,
    {
      providerRef: string;
      status: 'AUTHORIZED' | 'CAPTURED' | 'CANCELLED' | 'FAILED';
      money: Money;
    }
  >;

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
      signal.throwIfAborted();
      await sleep(this.config.creation.latencyInMs, undefined, { signal });
      signal.throwIfAborted();

      const key = `${req.paymentId}:payment`;

      const alreadyExistingPayment = this.payments.get(key);

      if (
        alreadyExistingPayment &&
        alreadyExistingPayment.money.equals(req.amount)
      ) {
        return {
          kind: 'SUCCESS',
          data: { providerRef: alreadyExistingPayment.providerRef },
        };
      }

      if (
        alreadyExistingPayment &&
        !alreadyExistingPayment.money.equals(req.amount)
      ) {
        return {
          kind: 'REJECTED',
          code: 'CONFLICT_WITH_PAYMENT',
          message: `There is already a conflicting payment with this ID`,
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
        money: req.amount,
      });

      if (this.config.creation.outcome === 'UNCERTAIN') {
        await sleep(this.config.creation.latencyInMs, undefined, { signal });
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

  capture(
    req: CaptureRequest,
    signal: AbortSignal,
  ): Promise<GatewayResult<CaptureData>> {
    throw new Error('Method not implemented.');
  }

  cancel(
    req: CancelRequest,
    signal: AbortSignal,
  ): Promise<GatewayResult<CancelData>> {
    throw new Error('Method not implemented.');
  }

  retrieve(
    req: RetrieveRequest,
    signal: AbortSignal,
  ): Promise<GatewayResult<CancelData>> {
    throw new Error('Method not implemented.');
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
}
