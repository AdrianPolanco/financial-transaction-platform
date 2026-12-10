import { setTimeout as sleep } from 'node:timers/promises';
import {
  type FakeWriteOperationConfig,
  PROVIDER_OUTCOME,
} from '../../../src/configuration/validation/schemas/index.js';
import { PAYMENT_FAILURE_CODE } from '../../../src/gateway/application/ports/payment-gateway.port.js';
import {
  ANY_STRING,
  BEFORE_LATENCY_MS,
  create,
  gatewayWith,
  LATENCY_MS,
  NEVER_ELAPSES_MS,
  PAYMENT_ID,
  PENDING,
  providerRefOf,
} from './fake-payment-gateway.fixtures.js';

const PROVIDER_REF_PATTERN = /^fake_pi_.+/;
const OTHER_PAYMENT_ID = 'payment-2';
// Los matchers asimétricos devuelven `any`; se anotan para no contaminar tipos.
const A_PROVIDER_REF: unknown = expect.stringMatching(PROVIDER_REF_PATTERN);
const A_FAILURE_CODE: unknown = expect.toBeOneOf(
  Object.values(PAYMENT_FAILURE_CODE),
);

function gatewayCreating(creation: Partial<FakeWriteOperationConfig> = {}) {
  return gatewayWith({ creation });
}

describe('FakePaymentGateway.create', () => {
  describe('SUCCESS', () => {
    it('create_SuccessOutcome_ReturnsFakeProviderRef', async () => {
      const result = await create(gatewayCreating());

      expect(providerRefOf(result)).toMatch(PROVIDER_REF_PATTERN);
    });

    it('create_SuccessOutcome_StoresPaymentAsAuthorized', async () => {
      const gateway = gatewayCreating();

      const providerRef = providerRefOf(await create(gateway));

      expect(gateway.findByPaymentId(PAYMENT_ID)).toEqual({
        providerRef,
        providerStatus: 'AUTHORIZED',
      });
    });

    it('create_DifferentPaymentIds_ReturnDifferentProviderRefs', async () => {
      const gateway = gatewayCreating();

      const first = providerRefOf(await create(gateway, PAYMENT_ID));
      const second = providerRefOf(await create(gateway, OTHER_PAYMENT_ID));

      expect(first).not.toBe(second);
    });
  });

  describe('idempotencia', () => {
    it('create_TwiceWithSamePaymentId_ReturnsSameProviderRef', async () => {
      const gateway = gatewayCreating();

      const first = providerRefOf(await create(gateway));
      const second = providerRefOf(await create(gateway));

      expect(second).toBe(first);
    });

    it('create_ConcurrentCallsWithSamePaymentId_ReturnSameProviderRef', async () => {
      const gateway = gatewayCreating({ latencyInMs: BEFORE_LATENCY_MS });

      const [first, second] = await Promise.all([
        create(gateway),
        create(gateway),
      ]);

      expect(providerRefOf(second)).toBe(providerRefOf(first));
    });

    it('create_SamePaymentIdInAnotherInstance_DoesNotShareState', async () => {
      await create(gatewayCreating());

      expect(gatewayCreating().findByPaymentId(PAYMENT_ID)).toBeUndefined();
    });
  });

  describe('REJECTED', () => {
    it('create_RejectedOutcome_ReturnsRejectedWithDomainFailureCode', async () => {
      const gateway = gatewayCreating({ outcome: PROVIDER_OUTCOME.REJECTED });

      const result = await create(gateway);

      expect(result).toEqual({
        kind: 'REJECTED',
        code: A_FAILURE_CODE,
        message: ANY_STRING,
      });
    });

    it('create_RejectedOutcome_StoresNothing', async () => {
      const gateway = gatewayCreating({ outcome: PROVIDER_OUTCOME.REJECTED });

      await create(gateway);

      expect(gateway.findByPaymentId(PAYMENT_ID)).toBeUndefined();
    });
  });

  describe('RETRYABLE_ERROR', () => {
    it('create_RetryableErrorOutcome_ReturnsRetryableErrorAndStoresNothing', async () => {
      const gateway = gatewayCreating({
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
      const gateway = gatewayCreating({ outcome: PROVIDER_OUTCOME.UNCERTAIN });

      const result = await create(gateway);

      expect(result).toEqual({ kind: 'UNCERTAIN', reason: ANY_STRING });
    });

    it('create_UncertainOutcome_StoresPaymentAnyway', async () => {
      const gateway = gatewayCreating({ outcome: PROVIDER_OUTCOME.UNCERTAIN });

      await create(gateway);

      expect(gateway.findByPaymentId(PAYMENT_ID)).toEqual({
        providerRef: A_PROVIDER_REF,
        providerStatus: 'AUTHORIZED',
      });
    });
  });

  describe('latencia y abort', () => {
    it('create_WithLatency_DoesNotResolveBeforeItElapses', async () => {
      const pending = create(gatewayCreating({ latencyInMs: LATENCY_MS }));

      const winner = await Promise.race([
        pending,
        sleep(BEFORE_LATENCY_MS, PENDING),
      ]);

      expect(winner).toBe(PENDING);
      await expect(pending).resolves.toMatchObject({ kind: 'SUCCESS' });
    });

    it('create_AbortedDuringLatency_ReturnsUncertain', async () => {
      const controller = new AbortController();
      const gateway = gatewayCreating({ latencyInMs: NEVER_ELAPSES_MS });

      const pending = create(gateway, PAYMENT_ID, controller.signal);
      controller.abort();

      await expect(pending).resolves.toMatchObject({ kind: 'UNCERTAIN' });
    });
  });
});
