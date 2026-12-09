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
  RetrieveRequest,
} from '../../application/ports/payment-gateway.port.js';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../../configuration/validation/getValidationSchemas.helper.js';
import {
  FAKE_GATEWAY_LATENCY_MS,
  NodeEnv,
  PROVIDER,
} from '../../../configuration/validation/schemas/index.js';

@Injectable()
export class FakePaymentGateway implements PaymentGateway {
  private readonly configuredLatencyInMs: number;
  private readonly provider: 'fake' | 'stripe';

  constructor(private readonly configService: ConfigService<Env, true>) {
    if (configService.get('NODE_ENV', { infer: true }) === NodeEnv.PROD) {
      throw new Error('FakePaymentGateway cannot be used in production.');
    }

    const provider = configService.get(PROVIDER, { infer: true });

    if (provider !== 'fake') {
      throw new Error('FakePaymentGateway cannot be used with these settings.');
    }

    const configuredLatencyInMs = configService.get(FAKE_GATEWAY_LATENCY_MS, {
      infer: true,
    });
    this.configuredLatencyInMs = configuredLatencyInMs;
  }

  create(
    req: CreatePaymentRequest,
    signal: AbortSignal,
  ): Promise<GatewayResult<CreatePaymentData>> {
    throw new Error('Method not implemented.');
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
}
