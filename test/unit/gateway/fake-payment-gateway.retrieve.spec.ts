import { setTimeout as sleep } from 'node:timers/promises';
import { PROVIDER_OUTCOME } from '../../../src/configuration/validation/schemas/index.js';
import { type RetrieveRequest } from '../../../src/gateway/application/ports/payment-gateway.port.js';
import { type FakePaymentGateway } from '../../../src/gateway/infrastructure/adapters/fake-payment-gateway.adapter.js';
import { usd } from '../shared-kernel/money.fixtures.js';
import {
  AMOUNT_MINOR,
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

const UNKNOWN_PROVIDER_REF = 'fake_pi_does-not-exist';
const UNKNOWN_PAYMENT_ID = 'payment-unknown';
const NOT_FOUND = { kind: 'SUCCESS', data: {} };

function retrieve(
  gateway: FakePaymentGateway,
  request: Partial<RetrieveRequest> = {},
  signal = new AbortController().signal,
) {
  return gateway.retrieve({ paymentId: PAYMENT_ID, ...request }, signal);
}

async function authorizedPayment(
  overrides: Parameters<typeof gatewayWith>[0] = {},
) {
  const gateway = gatewayWith(overrides);
  const providerRef = providerRefOf(await create(gateway));

  return { gateway, providerRef };
}

function found(providerRef: unknown, providerStatus: string) {
  return { kind: 'SUCCESS', data: { providerRef, providerStatus } };
}

describe('FakePaymentGateway.retrieve', () => {
  describe('pago existente', () => {
    it('retrieve_ByProviderRef_ReturnsRefAndStatus', async () => {
      const { gateway, providerRef } = await authorizedPayment();

      const result = await retrieve(gateway, { providerRef });

      expect(result).toEqual(found(providerRef, 'AUTHORIZED'));
    });

    it('retrieve_WithoutProviderRef_ReturnsTheStoredRef', async () => {
      const { gateway, providerRef } = await authorizedPayment();

      const result = await retrieve(gateway);

      expect(result).toEqual(found(providerRef, 'AUTHORIZED'));
    });

    it('retrieve_AfterCapture_ReturnsCaptured', async () => {
      const { gateway, providerRef } = await authorizedPayment();
      await gateway.capture(
        { paymentId: PAYMENT_ID, providerRef, amount: usd(AMOUNT_MINOR) },
        new AbortController().signal,
      );

      const result = await retrieve(gateway, { providerRef });

      expect(result).toEqual(found(providerRef, 'CAPTURED'));
    });

    it('retrieve_AfterCancel_ReturnsCancelled', async () => {
      const { gateway, providerRef } = await authorizedPayment();
      await gateway.cancel(
        { paymentId: PAYMENT_ID, providerRef },
        new AbortController().signal,
      );

      const result = await retrieve(gateway, { providerRef });

      expect(result).toEqual(found(providerRef, 'CANCELLED'));
    });

    it('retrieve_CalledTwice_ReturnsTheSameAndChangesNothing', async () => {
      const { gateway } = await authorizedPayment();

      const first = await retrieve(gateway);
      const second = await retrieve(gateway);

      expect(second).toEqual(first);
      expect(gateway.findByPaymentId(PAYMENT_ID)?.providerStatus).toBe(
        'AUTHORIZED',
      );
    });
  });

  describe('pago inexistente', () => {
    // La consulta funcionó y no hay nada: SUCCESS sin datos, no REJECTED.
    it.each([
      ['UnknownPaymentId', { paymentId: UNKNOWN_PAYMENT_ID }],
      ['ProviderRefThatDoesNotMatch', { providerRef: UNKNOWN_PROVIDER_REF }],
    ])('retrieve_%s_ReturnsSuccessWithoutData', async (_case, request) => {
      const { gateway } = await authorizedPayment();

      const result = await retrieve(gateway, request);

      expect(result).toEqual(NOT_FOUND);
    });
  });

  describe('reconciliación tras create', () => {
    it('retrieve_AfterUncertainCreate_FindsTheAuthorizedPayment', async () => {
      const gateway = gatewayWith({
        creation: { outcome: PROVIDER_OUTCOME.UNCERTAIN },
      });
      await create(gateway);

      const result = await retrieve(gateway);

      expect(result).toEqual(found(ANY_STRING, 'AUTHORIZED'));
    });

    it('retrieve_AfterRetryableCreate_ReturnsSuccessWithoutData', async () => {
      // No se llegó a crear nada: es seguro reintentar el create.
      const gateway = gatewayWith({
        creation: { outcome: PROVIDER_OUTCOME.RETRYABLE_ERROR },
      });
      await create(gateway);

      const result = await retrieve(gateway);

      expect(result).toEqual(NOT_FOUND);
    });
  });

  describe('latencia y abort', () => {
    it('retrieve_WithLatency_DoesNotResolveBeforeItElapses', async () => {
      const { gateway } = await authorizedPayment({
        retrieve: { latencyInMs: LATENCY_MS },
      });

      const pending = retrieve(gateway);
      const winner = await Promise.race([
        pending,
        sleep(BEFORE_LATENCY_MS, PENDING),
      ]);

      expect(winner).toBe(PENDING);
      await expect(pending).resolves.toMatchObject({ kind: 'SUCCESS' });
    });

    it('retrieve_AbortedDuringLatency_ReturnsUncertain', async () => {
      const { gateway } = await authorizedPayment({
        retrieve: { latencyInMs: NEVER_ELAPSES_MS },
      });
      const controller = new AbortController();

      const pending = retrieve(gateway, {}, controller.signal);
      controller.abort();

      await expect(pending).resolves.toMatchObject({ kind: 'UNCERTAIN' });
    });
  });
});
