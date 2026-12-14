import {
  type ProviderOutcome,
  PROVIDER_OUTCOME,
} from '../../../src/configuration/validation/schemas/index.js';
import { err } from '../../../src/common/index.js';
import { CreatePaymentUseCase } from '../../../src/payments/application/useCases/create/create-payment.use-case.js';
import { PaymentUpdateConflictError } from '../../../src/payments/domain/errors/payment-update-conflict.error.js';
import { PaymentAlreadyExistsError } from '../../../src/payments/domain/errors/payment-existing.error.js';
import { PaymentId } from '../../../src/payments/domain/types/payment-id.type.js';
import { InMemoryPaymentRepository } from '../../../src/payments/infrastructure/adapters/in-memory-payment-repository.adapter.js';
import { gatewayWith } from '../gateway/fake-payment-gateway.fixtures.js';
import { newId } from './payment.fixtures.js';

const VALID_AMOUNT = '10.50';
const VALID_CURRENCY = 'USD';
const UNSUPPORTED_CURRENCY = 'XXX';
const MALFORMED_AMOUNT = 'abc';
const VALIDATION_ERROR = 'VALIDATION_ERROR';
const PROVIDER_REF_PATTERN = /^fake_pi_.+/;

const OUTCOME_TO_STATUS = [
  [PROVIDER_OUTCOME.SUCCESS, 'AUTHORIZED'],
  [PROVIDER_OUTCOME.REJECTED, 'FAILED'],
  [PROVIDER_OUTCOME.UNCERTAIN, 'UNKNOWN'],
] as const;

function setup(creationOutcome: ProviderOutcome = PROVIDER_OUTCOME.SUCCESS) {
  const paymentId: PaymentId = newId();
  const repository = new InMemoryPaymentRepository();
  const gateway = gatewayWith({ creation: { outcome: creationOutcome } });
  const useCase = new CreatePaymentUseCase(
    { next: () => paymentId },
    repository,
    gateway,
  );

  return { paymentId, repository, gateway, useCase };
}

const validRequest = {
  amount: VALID_AMOUNT,
  currencyId: VALID_CURRENCY,
} as const;

describe('CreatePayment', () => {
  describe('Happy path', () => {
    it('execute_GatewaySuccess_ReturnsSuccessWithAuthorizedPayment', async () => {
      const { useCase, paymentId } = setup();

      const res = await useCase.execute(validRequest);

      expect(res).toMatchObject({
        outcome: PROVIDER_OUTCOME.SUCCESS,
        paymentId,
        effect: 'APPLIED',
        previousStatus: 'CREATION_PENDING',
        currentStatus: 'AUTHORIZED',
      });
      expect(res.providerRef).toMatch(PROVIDER_REF_PATTERN);
    });

    it('execute_GatewaySuccess_PersistsAuthorizedPaymentWithProviderRef', async () => {
      const { useCase, repository, paymentId } = setup();

      const res = await useCase.execute(validRequest);
      const stored = await repository.findById(paymentId);

      expect(stored?.status).toBe('AUTHORIZED');
      expect(stored?.provider_payment_id).toBe(res.providerRef);
    });

    it('execute_GatewaySuccess_StoresPaymentWithVersionOne', async () => {
      // save inserta la versión 0 y el update posterior la sube a 1.
      const { useCase, repository, paymentId } = setup();

      await useCase.execute(validRequest);

      expect((await repository.findById(paymentId))?.version).toBe(1);
    });

    it('execute_GatewaySuccess_ReturnsTheRequestedMoney', async () => {
      const { useCase } = setup();

      const res = await useCase.execute(validRequest);

      expect(res.money?.amount_minor).toBe(1050n);
      expect(res.money?.currency.code).toBe(VALID_CURRENCY);
    });
  });

  describe('traducción resultado del gateway → evento', () => {
    it.each(OUTCOME_TO_STATUS)(
      'execute_Gateway%s_PersistsPaymentAs%s',
      async (outcome, expectedStatus) => {
        const { useCase, repository, paymentId } = setup(outcome);

        const res = await useCase.execute(validRequest);

        expect(res.outcome).toBe(outcome);
        expect(res.currentStatus).toBe(expectedStatus);
        expect((await repository.findById(paymentId))?.status).toBe(
          expectedStatus,
        );
      },
    );

    it('execute_GatewayRejected_DoesNotStoreAProviderRef', async () => {
      const { useCase, repository, paymentId } = setup(
        PROVIDER_OUTCOME.REJECTED,
      );

      await useCase.execute(validRequest);

      expect(
        (await repository.findById(paymentId))?.provider_payment_id,
      ).toBeNull();
    });

    it('execute_GatewayUncertain_LeavesPaymentUnknown', async () => {
      // Un timeout del Fake no debe dar por autorizado ni por fallido el pago.
      const { useCase, repository, paymentId } = setup(
        PROVIDER_OUTCOME.UNCERTAIN,
      );

      await useCase.execute(validRequest);

      expect((await repository.findById(paymentId))?.status).toBe('UNKNOWN');
    });
  });

  describe('error recuperable', () => {
    it('execute_GatewayRetryableError_ReturnsRetryableErrorOutcome', async () => {
      const { useCase } = setup(PROVIDER_OUTCOME.RETRYABLE_ERROR);

      const res = await useCase.execute(validRequest);

      expect(res.outcome).toBe(PROVIDER_OUTCOME.RETRYABLE_ERROR);
    });

    it('execute_GatewayRetryableError_ProducesNoEventAndKeepsStatus', async () => {
      const { useCase, repository, paymentId } = setup(
        PROVIDER_OUTCOME.RETRYABLE_ERROR,
      );

      await useCase.execute(validRequest);
      const stored = await repository.findById(paymentId);

      expect(stored?.status).toBe('CREATION_PENDING');
      // Sin update: la versión sigue siendo la del insert.
      expect(stored?.version).toBe(0);
    });
  });

  describe('validación', () => {
    it('execute_UnsupportedCurrency_ReturnsValidationError', async () => {
      const { useCase } = setup();

      const res = await useCase.execute({
        amount: VALID_AMOUNT,
        // @ts-expect-error: una moneda fuera de CurrencyId solo llega en runtime (HTTP).
        currencyId: UNSUPPORTED_CURRENCY,
      });

      expect(res.outcome).toBe(VALIDATION_ERROR);
      expect(res.reason).toBeTruthy();
    });

    it('execute_MalformedAmount_ReturnsValidationError', async () => {
      const { useCase } = setup();

      const res = await useCase.execute({
        amount: MALFORMED_AMOUNT,
        currencyId: VALID_CURRENCY,
      });

      expect(res.outcome).toBe(VALIDATION_ERROR);
      expect(res.reason).toBeTruthy();
    });

    it('execute_InvalidInput_DoesNotPersistNorCallTheGateway', async () => {
      const { useCase, repository, gateway, paymentId } = setup();
      const createSpy = vi.spyOn(gateway, 'create');

      await useCase.execute({
        amount: MALFORMED_AMOUNT,
        currencyId: VALID_CURRENCY,
      });

      expect(createSpy).not.toHaveBeenCalled();
      expect(await repository.findById(paymentId)).toBeNull();
    });
  });

  describe('fallos del repositorio', () => {
    it('execute_SaveReturnsErr_DoesNotCallTheGateway', async () => {
      const { useCase, repository, gateway } = setup();
      vi.spyOn(repository, 'save').mockResolvedValue(
        err(new PaymentAlreadyExistsError()),
      );
      const createSpy = vi.spyOn(gateway, 'create');

      const res = await useCase.execute(validRequest);

      expect(res.outcome).toBe(PROVIDER_OUTCOME.REJECTED);
      expect(createSpy).not.toHaveBeenCalled();
    });

    it('execute_UpdateConflict_ReturnsRetryableError', async () => {
      const { useCase, repository } = setup();
      vi.spyOn(repository, 'update').mockResolvedValue(
        err(new PaymentUpdateConflictError()),
      );

      const res = await useCase.execute(validRequest);

      expect(res.outcome).toBe(PROVIDER_OUTCOME.RETRYABLE_ERROR);
    });
  });

  describe('contrato con el gateway', () => {
    it('execute_ValidRequest_CallsGatewayOnceWithPaymentIdAndAmount', async () => {
      const { useCase, gateway, paymentId } = setup();
      const createSpy = vi.spyOn(gateway, 'create');

      await useCase.execute(validRequest);

      expect(createSpy).toHaveBeenCalledTimes(1);
      expect(createSpy.mock.calls[0]?.[0]).toMatchObject({
        paymentId,
        amount: { amount_minor_value: 1050n },
      });
    });
  });
});
