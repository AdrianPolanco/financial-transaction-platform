import { setTimeout as sleep } from 'node:timers/promises';
import {
  type FakeGatewayConfig,
  type FakeWriteOperationConfig,
  PROVIDER_OUTCOME,
} from '../../../src/configuration/validation/schemas/index.js';
import {
  type CreatePaymentData,
  type GatewayResult,
  PAYMENT_FAILURE_CODE,
} from '../../../src/gateway/application/ports/payment-gateway.port.js';
import { FakePaymentGateway } from '../../../src/gateway/infrastructure/adapters/fake-payment-gateway.adapter.js';
import { PAYMENT_PROVIDER } from '../../../src/payments/domain/types/payment-provider.type.js';
import { usd } from '../shared-kernel/money.fixtures.js';
import { UuidV7IdGenerator } from '../../../src/shared-kernel/infrastructure/adapters/uuid-v7-id-generator.adapter.js';
import { ProviderRefId } from '../../../src/gateway/domain/provider-ref-id.type.js';

// Se usan temporizadores reales: los falsos de Vitest no controlan
// `node:timers/promises`, y así el test no depende de cómo se implemente la espera.
const LATENCY_MS = 200;
const BEFORE_LATENCY_MS = 20;
const NEVER_ELAPSES_MS = 30_000;
const PENDING = 'PENDING';
const PROVIDER_REF_PATTERN = /^fake_pi_.+/;
const PAYMENT_ID = 'payment-1';
const OTHER_PAYMENT_ID = 'payment-2';
const AMOUNT_MINOR = 1050n;
// `expect.any` y compañía devuelven `any`; se anotan para no contaminar tipos.
const ANY_STRING: unknown = expect.any(String);
const A_PROVIDER_REF: unknown = expect.stringMatching(PROVIDER_REF_PATTERN);
const A_FAILURE_CODE: unknown = expect.toBeOneOf(
  Object.values(PAYMENT_FAILURE_CODE),
);

function gatewayWith(creation: Partial<FakeWriteOperationConfig> = {}) {
  const operation = { latencyInMs: 0, outcome: PROVIDER_OUTCOME.SUCCESS };
  const config: FakeGatewayConfig = {
    provider: PAYMENT_PROVIDER.FAKE,
    creation: { ...operation, ...creation },
    capture: operation,
    cancel: operation,
    retrieve: { latencyInMs: 0 },
  };

  return new FakePaymentGateway(config, new UuidV7IdGenerator<ProviderRefId>());
}

function create(
  gateway: FakePaymentGateway,
  paymentId = PAYMENT_ID,
  signal = new AbortController().signal,
) {
  return gateway.create({ paymentId, amount: usd(AMOUNT_MINOR) }, signal);
}

function providerRefOf(result: GatewayResult<CreatePaymentData>) {
  if (result.kind !== 'SUCCESS') {
    throw new Error(`Expected SUCCESS but got ${result.kind}`);
  }

  return result.data.providerRef;
}

describe('FakePaymentGateway.create', () => {
  describe('SUCCESS', () => {
    it('create_SuccessOutcome_ReturnsFakeProviderRef', async () => {
      const result = await create(gatewayWith());

      expect(providerRefOf(result)).toMatch(PROVIDER_REF_PATTERN);
    });

    it('create_SuccessOutcome_StoresPaymentAsAuthorized', async () => {
      const gateway = gatewayWith();

      const providerRef = providerRefOf(await create(gateway));

      expect(gateway.findByPaymentId(PAYMENT_ID)).toEqual({
        providerRef,
        providerStatus: 'AUTHORIZED',
      });
    });

    it('create_DifferentPaymentIds_ReturnDifferentProviderRefs', async () => {
      const gateway = gatewayWith();

      const first = providerRefOf(await create(gateway, PAYMENT_ID));
      const second = providerRefOf(await create(gateway, OTHER_PAYMENT_ID));

      expect(first).not.toBe(second);
    });
  });

  describe('idempotencia', () => {
    it('create_TwiceWithSamePaymentId_ReturnsSameProviderRef', async () => {
      const gateway = gatewayWith();

      const first = providerRefOf(await create(gateway));
      const second = providerRefOf(await create(gateway));

      expect(second).toBe(first);
    });

    it('create_ConcurrentCallsWithSamePaymentId_ReturnSameProviderRef', async () => {
      const gateway = gatewayWith({ latencyInMs: BEFORE_LATENCY_MS });

      const [first, second] = await Promise.all([
        create(gateway),
        create(gateway),
      ]);

      expect(providerRefOf(second)).toBe(providerRefOf(first));
    });

    it('create_SamePaymentIdInAnotherInstance_DoesNotShareState', async () => {
      await create(gatewayWith());

      expect(gatewayWith().findByPaymentId(PAYMENT_ID)).toBeUndefined();
    });
  });

  describe('REJECTED', () => {
    it('create_RejectedOutcome_ReturnsRejectedWithDomainFailureCode', async () => {
      const gateway = gatewayWith({ outcome: PROVIDER_OUTCOME.REJECTED });

      const result = await create(gateway);

      expect(result).toEqual({
        kind: 'REJECTED',
        code: A_FAILURE_CODE,
        message: ANY_STRING,
      });
    });

    it('create_RejectedOutcome_StoresNothing', async () => {
      const gateway = gatewayWith({ outcome: PROVIDER_OUTCOME.REJECTED });

      await create(gateway);

      expect(gateway.findByPaymentId(PAYMENT_ID)).toBeUndefined();
    });
  });

  describe('RETRYABLE_ERROR', () => {
    it('create_RetryableErrorOutcome_ReturnsRetryableErrorAndStoresNothing', async () => {
      const gateway = gatewayWith({
        outcome: PROVIDER_OUTCOME.RETRYABLE_ERROR,
      });

      const result = await create(gateway);

      expect(result).toEqual({
        kind: 'RETRYABLE_ERROR',
        reason: ANY_STRING,
      });
      expect(gateway.findByPaymentId(PAYMENT_ID)).toBeUndefined();
    });
  });

  describe('UNCERTAIN', () => {
    it('create_UncertainOutcome_ReturnsUncertain', async () => {
      const gateway = gatewayWith({ outcome: PROVIDER_OUTCOME.UNCERTAIN });

      const result = await create(gateway);

      expect(result).toEqual({ kind: 'UNCERTAIN', reason: ANY_STRING });
    });

    it('create_UncertainOutcome_StoresPaymentAnyway', async () => {
      const gateway = gatewayWith({ outcome: PROVIDER_OUTCOME.UNCERTAIN });

      await create(gateway);

      expect(gateway.findByPaymentId(PAYMENT_ID)).toEqual({
        providerRef: A_PROVIDER_REF,
        providerStatus: 'AUTHORIZED',
      });
    });
  });

  describe('latencia y abort', () => {
    it('create_WithLatency_DoesNotResolveBeforeItElapses', async () => {
      const pending = create(gatewayWith({ latencyInMs: LATENCY_MS }));

      const winner = await Promise.race([
        pending,
        sleep(BEFORE_LATENCY_MS, PENDING),
      ]);

      expect(winner).toBe(PENDING);
      await expect(pending).resolves.toMatchObject({ kind: 'SUCCESS' });
    });

    it('create_AbortedDuringLatency_ReturnsUncertain', async () => {
      const controller = new AbortController();
      const gateway = gatewayWith({ latencyInMs: NEVER_ELAPSES_MS });

      const pending = create(gateway, PAYMENT_ID, controller.signal);
      controller.abort();

      await expect(pending).resolves.toMatchObject({ kind: 'UNCERTAIN' });
    });
  });
});
