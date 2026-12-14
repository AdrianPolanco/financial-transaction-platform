import { err } from '../../../src/common/index.js';
import { PROVIDER_OUTCOME } from '../../../src/configuration/validation/schemas/index.js';
import { PaymentUpdateConflictError } from '../../../src/payments/domain/errors/payment-update-conflict.error.js';
import {
  AMOUNT,
  CURRENCY,
  MISSING_PAYMENT_ID,
  useCasesWith,
} from './payment-use-case.fixtures.js';

const VALIDATION_ERROR = 'VALIDATION_ERROR';
const NOT_FOUND = 'NOT_FOUND';
const INVALID_TRANSITION = 'INVALID_TRANSITION';
const MALFORMED_AMOUNT = 'abc';
const GREATER_AMOUNT = '99.99';
// Tras create (insert v0 + update v1) el pago está en la versión 1.
const VERSION_AFTER_CREATE = 1;

async function authorized(outcomes: Parameters<typeof useCasesWith>[0] = {}) {
  const ctx = useCasesWith(outcomes);
  await ctx.createAuthorized();
  const request = {
    paymentId: ctx.paymentId,
    amount: AMOUNT,
    currencyId: CURRENCY,
  } as const;

  return { ...ctx, request };
}

describe('CapturePaymentUseCase', () => {
  describe('camino feliz', () => {
    it('execute_AuthorizedPayment_ReturnsSuccessAndCapturedStatus', async () => {
      const { capture, request } = await authorized();

      const res = await capture.execute(request);

      expect(res).toMatchObject({
        outcome: PROVIDER_OUTCOME.SUCCESS,
        effect: 'APPLIED',
        previousStatus: 'AUTHORIZED',
        currentStatus: 'CAPTURED',
      });
    });

    it('execute_AuthorizedPayment_PersistsCapturedPayment', async () => {
      const { capture, request, repository, paymentId } = await authorized();

      await capture.execute(request);

      expect((await repository.findById(paymentId))?.status).toBe('CAPTURED');
    });
  });

  describe('resultado del gateway sin cambio de estado', () => {
    it.each([
      PROVIDER_OUTCOME.REJECTED,
      PROVIDER_OUTCOME.RETRYABLE_ERROR,
      PROVIDER_OUTCOME.UNCERTAIN,
    ])(
      'execute_Gateway%s_ReturnsThatOutcomeAndKeepsAuthorized',
      async (outcome) => {
        const { capture, request, repository, paymentId } = await authorized({
          capture: outcome,
        });

        const res = await capture.execute(request);
        const stored = await repository.findById(paymentId);

        expect(res.outcome).toBe(outcome);
        expect(stored?.status).toBe('AUTHORIZED');
        // Sin evento no hay update: la versión no se mueve.
        expect(stored?.version).toBe(VERSION_AFTER_CREATE);
      },
    );

    it('execute_AmountGreaterThanAuthorized_IsRejectedAndKeepsAuthorized', async () => {
      const { capture, request, repository, paymentId } = await authorized();

      const res = await capture.execute({ ...request, amount: GREATER_AMOUNT });

      expect(res.outcome).toBe(PROVIDER_OUTCOME.REJECTED);
      expect((await repository.findById(paymentId))?.status).toBe('AUTHORIZED');
    });
  });

  describe('validación', () => {
    it('execute_MalformedAmount_ReturnsValidationErrorWithoutCallingGateway', async () => {
      const { capture, request, gateway } = await authorized();
      const spy = vi.spyOn(gateway, 'capture');

      const res = await capture.execute({
        ...request,
        amount: MALFORMED_AMOUNT,
      });

      expect(res.outcome).toBe(VALIDATION_ERROR);
      expect(spy).not.toHaveBeenCalled();
    });

    it('execute_UnknownPayment_ReturnsErrorWithoutCallingGateway', async () => {
      const { capture, request, gateway } = await authorized();
      const spy = vi.spyOn(gateway, 'capture');

      const res = await capture.execute({
        ...request,
        paymentId: MISSING_PAYMENT_ID,
      });

      expect(res.outcome).toBe(NOT_FOUND);
      expect(spy).not.toHaveBeenCalled();
    });
  });

  describe('estados en los que no se puede capturar', () => {
    it('execute_CancelledPayment_DoesNotCaptureAndKeepsCancelled', async () => {
      const { capture, cancel, request, repository, paymentId } =
        await authorized();
      await cancel.execute(request);

      const res = await capture.execute(request);

      expect(res.outcome).toBe(INVALID_TRANSITION);
      expect((await repository.findById(paymentId))?.status).toBe('CANCELLED');
    });
    it('execute_FailedPayment_DoesNotCallTheGateway', async () => {
      const { capture, request, gateway } = await authorized({
        creation: PROVIDER_OUTCOME.REJECTED,
      });
      const spy = vi.spyOn(gateway, 'capture');

      await capture.execute(request);

      expect(spy).not.toHaveBeenCalled();
    });
  });

  describe('idempotencia', () => {
    it('execute_AlreadyCaptured_StillReturnsSuccessAndStaysCaptured', async () => {
      const { capture, request, repository, paymentId } = await authorized();
      await capture.execute(request);

      const res = await capture.execute(request);

      expect(res.outcome).toBe(PROVIDER_OUTCOME.SUCCESS);
      expect((await repository.findById(paymentId))?.status).toBe('CAPTURED');
    });
    it('execute_AlreadyCaptured_ReportsNoOpAndDoesNotBumpVersion', async () => {
      const { capture, request, repository, paymentId } = await authorized();
      await capture.execute(request);
      const versionAfterFirst = (await repository.findById(paymentId))?.version;

      const res = await capture.execute(request);

      expect(res.effect).toBe('NO_OP');
      expect((await repository.findById(paymentId))?.version).toBe(
        versionAfterFirst,
      );
    });
  });

  describe('motivo del rechazo', () => {
    it('execute_GatewayRejected_ReturnsTheProviderMessage', async () => {
      const { capture, request } = await authorized({
        capture: PROVIDER_OUTCOME.REJECTED,
      });

      const res = await capture.execute(request);

      expect(res.reason).toBeTruthy();
      expect(res.effect).toBeUndefined();
    });

    it('execute_CaptureAgainWithOtherAmount_IsRejectedByTheGateway', async () => {
      const { capture, request } = await authorized();
      await capture.execute(request);

      const res = await capture.execute({ ...request, amount: '5.00' });

      expect(res.outcome).toBe(PROVIDER_OUTCOME.REJECTED);
    });
  });

  describe('fallos del repositorio', () => {
    it('execute_UpdateConflict_ReturnsRetryableError', async () => {
      const { capture, request, repository } = await authorized();
      vi.spyOn(repository, 'update').mockResolvedValue(
        err(new PaymentUpdateConflictError()),
      );

      const res = await capture.execute(request);

      expect(res.outcome).toBe(PROVIDER_OUTCOME.RETRYABLE_ERROR);
    });
  });

  describe('contrato con el gateway', () => {
    it('execute_AuthorizedPayment_SendsProviderRefAndAmountToGateway', async () => {
      const { capture, request, gateway, repository, paymentId } =
        await authorized();
      const spy = vi.spyOn(gateway, 'capture');
      const stored = await repository.findById(paymentId);

      await capture.execute(request);

      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy.mock.calls[0]?.[0]).toMatchObject({
        paymentId,
        providerRef: stored?.provider_payment_id,
        amount: { amount_minor_value: 1050n },
      });
    });
  });
});
