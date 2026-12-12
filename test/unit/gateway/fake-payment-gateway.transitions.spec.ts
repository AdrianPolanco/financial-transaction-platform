import { setTimeout as sleep } from 'node:timers/promises';
import { PROVIDER_OUTCOME } from '../../../src/configuration/validation/schemas/index.js';
import { PAYMENT_FAILURE_CODE } from '../../../src/gateway/application/ports/payment-gateway.port.js';
import { type FakePaymentGateway } from '../../../src/gateway/infrastructure/adapters/fake-payment-gateway.adapter.js';
import { dop, usd } from '../shared-kernel/money.fixtures.js';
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

const OPERATIONS = [
  { operation: 'capture', finalStatus: 'CAPTURED', opposite: 'cancel' },
  { operation: 'cancel', finalStatus: 'CANCELLED', opposite: 'capture' },
] as const;

type Operation = (typeof OPERATIONS)[number]['operation'];

type CallOptions = {
  paymentId?: string;
  amount?: ReturnType<typeof usd>;
  signal?: AbortSignal;
};

function call(
  gateway: FakePaymentGateway,
  operation: Operation,
  providerRef: string,
  {
    paymentId = PAYMENT_ID,
    amount = usd(AMOUNT_MINOR),
    signal = new AbortController().signal,
  }: CallOptions = {},
) {
  return operation === 'capture'
    ? gateway.capture({ paymentId, providerRef, amount }, signal)
    : gateway.cancel({ paymentId, providerRef }, signal);
}

/** Un gateway con un pago ya autorizado, listo para operar sobre él. */
async function authorizedPayment(
  overrides: Parameters<typeof gatewayWith>[0] = {},
) {
  const gateway = gatewayWith(overrides);
  const providerRef = providerRefOf(await create(gateway));

  return { gateway, providerRef };
}

function statusOf(gateway: FakePaymentGateway) {
  return gateway.findByPaymentId(PAYMENT_ID)?.providerStatus;
}

describe.each(OPERATIONS)(
  'FakePaymentGateway.$operation',
  ({ operation, finalStatus, opposite }) => {
    describe('pago autorizado', () => {
      it(`${operation}_AuthorizedPayment_ReturnsSuccessWithSameProviderRef`, async () => {
        const { gateway, providerRef } = await authorizedPayment();

        const result = await call(gateway, operation, providerRef);

        expect(result).toEqual({ kind: 'SUCCESS', data: { providerRef } });
      });

      it(`${operation}_AuthorizedPayment_ChangesStatusTo${finalStatus}`, async () => {
        const { gateway, providerRef } = await authorizedPayment();

        await call(gateway, operation, providerRef);

        expect(statusOf(gateway)).toBe(finalStatus);
      });
    });

    describe('estado actual', () => {
      it(`${operation}_Twice_ReturnsSuccessAndKeepsStatus`, async () => {
        const { gateway, providerRef } = await authorizedPayment();
        await call(gateway, operation, providerRef);

        const result = await call(gateway, operation, providerRef);

        expect(result).toEqual({ kind: 'SUCCESS', data: { providerRef } });
        expect(statusOf(gateway)).toBe(finalStatus);
      });

      it(`${operation}_AfterThe${opposite}_ReturnsRejectedAndKeepsStatus`, async () => {
        const { gateway, providerRef } = await authorizedPayment();
        await call(gateway, opposite, providerRef);
        const statusBefore = statusOf(gateway);

        const result = await call(gateway, operation, providerRef);

        expect(result).toMatchObject({ kind: 'REJECTED' });
        expect(statusOf(gateway)).toBe(statusBefore);
      });

      it(`${operation}_InvalidState_UsesACodeThatIsNotACardFailure`, async () => {
        const { gateway, providerRef } = await authorizedPayment();
        await call(gateway, opposite, providerRef);

        const result = await call(gateway, operation, providerRef);

        expect(result).toEqual({
          kind: 'REJECTED',
          code: ANY_STRING,
          message: ANY_STRING,
        });
        expect(Object.values(PAYMENT_FAILURE_CODE)).not.toContain(
          result.kind === 'REJECTED' ? result.code : undefined,
        );
      });

      it(`${operation}_InvalidStateWithUncertainOutcome_StillRejects`, async () => {
        // El estado se valida antes de aplicar el outcome configurado.
        const { gateway, providerRef } = await authorizedPayment({
          [operation]: { outcome: PROVIDER_OUTCOME.UNCERTAIN },
        });
        await call(gateway, opposite, providerRef);

        const result = await call(gateway, operation, providerRef);

        expect(result).toMatchObject({ kind: 'REJECTED' });
      });

      it(`${operation}_UnknownProviderRef_ReturnsRejected`, async () => {
        const { gateway } = await authorizedPayment();

        const result = await call(gateway, operation, UNKNOWN_PROVIDER_REF);

        expect(result).toMatchObject({ kind: 'REJECTED' });
        expect(statusOf(gateway)).toBe('AUTHORIZED');
      });

      it(`${operation}_UnknownPaymentId_ReturnsRejected`, async () => {
        const { gateway, providerRef } = await authorizedPayment();

        const result = await call(gateway, operation, providerRef, {
          paymentId: UNKNOWN_PAYMENT_ID,
        });

        expect(result).toMatchObject({ kind: 'REJECTED' });
        expect(statusOf(gateway)).toBe('AUTHORIZED');
      });
    });

    describe('outcome configurado', () => {
      it.each([PROVIDER_OUTCOME.REJECTED, PROVIDER_OUTCOME.RETRYABLE_ERROR])(
        `${operation}_%sOutcome_ReturnsItAndKeepsAuthorized`,
        async (outcome) => {
          const { gateway, providerRef } = await authorizedPayment({
            [operation]: { outcome },
          });

          const result = await call(gateway, operation, providerRef);

          expect(result).toMatchObject({ kind: outcome });
          expect(statusOf(gateway)).toBe('AUTHORIZED');
        },
      );

      it(`${operation}_UncertainOutcome_ReturnsUncertainButApplies`, async () => {
        const { gateway, providerRef } = await authorizedPayment({
          [operation]: { outcome: PROVIDER_OUTCOME.UNCERTAIN },
        });

        const result = await call(gateway, operation, providerRef);

        expect(result).toEqual({ kind: 'UNCERTAIN', reason: ANY_STRING });
        expect(statusOf(gateway)).toBe(finalStatus);
      });
    });

    describe('latencia y concurrencia', () => {
      it(`${operation}_WithLatency_DoesNotResolveBeforeItElapses`, async () => {
        const { gateway, providerRef } = await authorizedPayment({
          [operation]: { latencyInMs: LATENCY_MS },
        });

        const pending = call(gateway, operation, providerRef);
        const winner = await Promise.race([
          pending,
          sleep(BEFORE_LATENCY_MS, PENDING),
        ]);

        expect(winner).toBe(PENDING);
        await expect(pending).resolves.toMatchObject({ kind: 'SUCCESS' });
      });

      it(`${operation}_AbortedDuringLatency_ReturnsUncertain`, async () => {
        const { gateway, providerRef } = await authorizedPayment({
          [operation]: { latencyInMs: NEVER_ELAPSES_MS },
        });
        const controller = new AbortController();

        const pending = call(gateway, operation, providerRef, {
          signal: controller.signal,
        });
        controller.abort();

        await expect(pending).resolves.toMatchObject({ kind: 'UNCERTAIN' });
      });

      it(`${operation}_ConcurrentRetries_BothSucceed`, async () => {
        const { gateway, providerRef } = await authorizedPayment({
          [operation]: { latencyInMs: BEFORE_LATENCY_MS },
        });

        const results = await Promise.all([
          call(gateway, operation, providerRef),
          call(gateway, operation, providerRef),
        ]);

        expect(results.map((result) => result.kind)).toEqual([
          'SUCCESS',
          'SUCCESS',
        ]);
      });
    });
  },
);

describe('FakePaymentGateway.capture importe', () => {
  const partialAmount = usd(AMOUNT_MINOR - 1n);

  it('capture_AmountBelowAuthorized_ReturnsSuccess', async () => {
    const { gateway, providerRef } = await authorizedPayment();

    const result = await call(gateway, 'capture', providerRef, {
      amount: partialAmount,
    });

    expect(result).toEqual({ kind: 'SUCCESS', data: { providerRef } });
    expect(statusOf(gateway)).toBe('CAPTURED');
  });

  it('capture_TwiceWithDifferentAmount_ReturnsRejected', async () => {
    // Solo hay una captura: otro importe no es un reintento sino un conflicto.
    const { gateway, providerRef } = await authorizedPayment();
    await call(gateway, 'capture', providerRef, { amount: partialAmount });

    const result = await call(gateway, 'capture', providerRef);

    expect(result).toMatchObject({ kind: 'REJECTED' });
    expect(statusOf(gateway)).toBe('CAPTURED');
  });

  it.each([
    ['AboveAuthorized', usd(AMOUNT_MINOR + 1n)],
    ['InAnotherCurrency', dop(AMOUNT_MINOR)],
  ])('capture_Amount%s_ReturnsRejected', async (_case, amount) => {
    const { gateway, providerRef } = await authorizedPayment();

    const result = await call(gateway, 'capture', providerRef, { amount });

    expect(result).toMatchObject({ kind: 'REJECTED' });
    expect(statusOf(gateway)).toBe('AUTHORIZED');
  });
});

describe('FakePaymentGateway capture contra cancel', () => {
  it('captureAndCancel_Concurrent_OnlyOneSucceeds', async () => {
    const { gateway, providerRef } = await authorizedPayment({
      capture: { latencyInMs: BEFORE_LATENCY_MS },
      cancel: { latencyInMs: BEFORE_LATENCY_MS },
    });

    const [captured, cancelled] = await Promise.all([
      call(gateway, 'capture', providerRef),
      call(gateway, 'cancel', providerRef),
    ]);

    expect([captured.kind, cancelled.kind].toSorted()).toEqual([
      'REJECTED',
      'SUCCESS',
    ]);
    expect(statusOf(gateway)).toBe(
      captured.kind === 'SUCCESS' ? 'CAPTURED' : 'CANCELLED',
    );
  });
});
