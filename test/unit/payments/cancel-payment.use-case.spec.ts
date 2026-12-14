import { err } from '../../../src/common/index.js';
import { PROVIDER_OUTCOME } from '../../../src/configuration/validation/schemas/index.js';
import { PaymentUpdateConflictError } from '../../../src/payments/domain/errors/payment-update-conflict.error.js';
import {
  AMOUNT,
  CURRENCY,
  MISSING_PAYMENT_ID,
  useCasesWith,
} from './payment-use-case.fixtures.js';

const NOT_FOUND = 'NOT_FOUND';
const INVALID_TRANSITION = 'INVALID_TRANSITION';
const VERSION_AFTER_CREATE = 1;

async function authorized(outcomes: Parameters<typeof useCasesWith>[0] = {}) {
  const ctx = useCasesWith(outcomes);
  await ctx.createAuthorized();
  const request = {
    paymentId: ctx.paymentId,
  } as const;

  return { ...ctx, request };
}

describe('CancelPaymentUseCase', () => {
  describe('camino feliz', () => {
    it('execute_AuthorizedPayment_ReturnsSuccessAndCancelledStatus', async () => {
      const { cancel, request } = await authorized();

      const res = await cancel.execute(request);

      expect(res).toMatchObject({
        outcome: PROVIDER_OUTCOME.SUCCESS,
        effect: 'APPLIED',
        previousStatus: 'AUTHORIZED',
        currentStatus: 'CANCELLED',
      });
    });

    it('execute_AuthorizedPayment_PersistsCancelledPayment', async () => {
      const { cancel, request, repository, paymentId } = await authorized();

      await cancel.execute(request);

      expect((await repository.findById(paymentId))?.status).toBe('CANCELLED');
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
        const { cancel, request, repository, paymentId } = await authorized({
          cancel: outcome,
        });

        const res = await cancel.execute(request);
        const stored = await repository.findById(paymentId);

        expect(res.outcome).toBe(outcome);
        expect(stored?.status).toBe('AUTHORIZED');
        expect(stored?.version).toBe(VERSION_AFTER_CREATE);
      },
    );
  });

  describe('validación', () => {
    it('execute_UnknownPayment_ReturnsErrorWithoutCallingGateway', async () => {
      const { cancel, request, gateway } = await authorized();
      const spy = vi.spyOn(gateway, 'cancel');

      const res = await cancel.execute({
        ...request,
        paymentId: MISSING_PAYMENT_ID,
      });

      expect(res.outcome).toBe(NOT_FOUND);
      expect(spy).not.toHaveBeenCalled();
    });
  });

  describe('estados en los que no se puede cancelar', () => {
    it('execute_CapturedPayment_IsRejectedAndKeepsCaptured', async () => {
      const { capture, cancel, request, repository, paymentId } =
        await authorized();
      await capture.execute({
        ...request,
        amount: AMOUNT,
        currencyId: CURRENCY,
      });

      const res = await cancel.execute(request);

      expect(res.outcome).toBe(INVALID_TRANSITION);
      expect((await repository.findById(paymentId))?.status).toBe('CAPTURED');
    });
    it('execute_FailedPayment_DoesNotCallTheGateway', async () => {
      const { cancel, request, gateway } = await authorized({
        creation: PROVIDER_OUTCOME.REJECTED,
      });
      const spy = vi.spyOn(gateway, 'cancel');

      await cancel.execute(request);

      expect(spy).not.toHaveBeenCalled();
    });
  });

  describe('idempotencia', () => {
    it('execute_AlreadyCancelled_StillReturnsSuccessAndStaysCancelled', async () => {
      const { cancel, request, repository, paymentId } = await authorized();
      await cancel.execute(request);

      const res = await cancel.execute(request);

      expect(res.outcome).toBe(PROVIDER_OUTCOME.SUCCESS);
      expect((await repository.findById(paymentId))?.status).toBe('CANCELLED');
    });
    it('execute_AlreadyCancelled_ReportsNoOpAndDoesNotBumpVersion', async () => {
      const { cancel, request, repository, paymentId } = await authorized();
      await cancel.execute(request);
      const versionAfterFirst = (await repository.findById(paymentId))?.version;

      const res = await cancel.execute(request);

      expect(res.effect).toBe('NO_OP');
      expect((await repository.findById(paymentId))?.version).toBe(
        versionAfterFirst,
      );
    });
  });

  describe('motivo del rechazo', () => {
    it('execute_GatewayRejected_ReturnsTheProviderMessage', async () => {
      const { cancel, request } = await authorized({
        cancel: PROVIDER_OUTCOME.REJECTED,
      });

      const res = await cancel.execute(request);

      expect(res.reason).toBeTruthy();
      expect(res.effect).toBeUndefined();
    });
  });

  describe('fallos del repositorio', () => {
    it('execute_UpdateConflict_ReturnsRetryableError', async () => {
      const { cancel, request, repository } = await authorized();
      vi.spyOn(repository, 'update').mockResolvedValue(
        err(new PaymentUpdateConflictError()),
      );

      const res = await cancel.execute(request);

      expect(res.outcome).toBe(PROVIDER_OUTCOME.RETRYABLE_ERROR);
    });
  });
});
