import {
  type FakeGatewayConfig,
  type FakeReadOperationConfig,
  type FakeWriteOperationConfig,
  PROVIDER_OUTCOME,
} from '../../../src/configuration/validation/schemas/index.js';
import {
  type CreatePaymentData,
  type GatewayResult,
} from '../../../src/gateway/application/ports/payment-gateway.port.js';
import { type ProviderRefId } from '../../../src/gateway/domain/provider-ref-id.type.js';
import { FakePaymentGateway } from '../../../src/gateway/infrastructure/adapters/fake-payment-gateway.adapter.js';
import { PAYMENT_PROVIDER } from '../../../src/shared-kernel/domain/types/payment-provider.type.js';
import { UuidV7IdGenerator } from '../../../src/shared-kernel/infrastructure/adapters/uuid-v7-id-generator.adapter.js';
import { usd } from '../shared-kernel/money.fixtures.js';

// Se usan temporizadores reales: los falsos de Vitest no controlan
// `node:timers/promises`, y así el test no depende de cómo se implemente la espera.
export const LATENCY_MS = 200;
export const BEFORE_LATENCY_MS = 20;
export const NEVER_ELAPSES_MS = 30_000;
export const PENDING = 'PENDING';
export const PAYMENT_ID = 'payment-1';
export const AMOUNT_MINOR = 1050n;
// `expect.any` devuelve `any`; se anota para no contaminar tipos.
export const ANY_STRING: unknown = expect.any(String);

type WriteOverrides = Partial<
  Record<'creation' | 'capture' | 'cancel', Partial<FakeWriteOperationConfig>>
>;

type OperationOverrides = WriteOverrides & {
  retrieve?: Partial<FakeReadOperationConfig>;
};

/** Gateway fake donde todo es inmediato y exitoso salvo lo que se indique. */
export function gatewayWith(overrides: OperationOverrides = {}) {
  const operation = { latencyInMs: 0, outcome: PROVIDER_OUTCOME.SUCCESS };
  const config: FakeGatewayConfig = {
    provider: PAYMENT_PROVIDER.FAKE,
    creation: { ...operation, ...overrides.creation },
    capture: { ...operation, ...overrides.capture },
    cancel: { ...operation, ...overrides.cancel },
    retrieve: { latencyInMs: 0, ...overrides.retrieve },
  };

  return new FakePaymentGateway(config, new UuidV7IdGenerator<ProviderRefId>());
}

export function create(
  gateway: FakePaymentGateway,
  paymentId = PAYMENT_ID,
  signal = new AbortController().signal,
) {
  return gateway.create({ paymentId, amount: usd(AMOUNT_MINOR) }, signal);
}

export function providerRefOf(result: GatewayResult<CreatePaymentData>) {
  if (result.kind !== 'SUCCESS') {
    throw new Error(`Expected SUCCESS but got ${result.kind}`);
  }

  return result.data.providerRef;
}
