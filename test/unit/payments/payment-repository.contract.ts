import type { PaymentRepository } from '../../../src/payments/application/ports/payment-repository.port.js';
import { PAYMENT_ERROR_CODE } from '../../../src/payments/domain/constants/payment-error.constant.js';
import { INITIAL_PAYMENT_VERSION } from '../../../src/payments/domain/constants/payment-version.constant.js';
import { Payment } from '../../../src/payments/domain/payment.entity.js';
import { errorOf, usd, valueOf } from '../shared-kernel/money.fixtures.js';
import {
  AMOUNT_MINOR,
  CREATED_AT,
  newId,
  PROVIDER,
  UPDATED_AT,
} from './payment.fixtures.js';

const PROVIDER_PAYMENT_ID = 'pi_123';
const FAILURE_CODE = 'CARD_DECLINED';
const ARBITRARY_VERSION = 5;
const WRITERS = 25;
const MISSING_PAYMENT_MESSAGE = 'The payment saved by the test was not found.';

const pendingPayment = (version: number = INITIAL_PAYMENT_VERSION) =>
  valueOf(
    Payment.of(
      newId(),
      usd(AMOUNT_MINOR),
      PROVIDER,
      'CREATION_PENDING',
      CREATED_AT,
      UPDATED_AT,
      version,
    ),
  );

const nextMacrotask = () =>
  new Promise<void>((resolve) => setImmediate(resolve));

/**
 * Suite de contrato de `PaymentRepository`: la misma se ejecuta contra la
 * implementación en memoria y, en la fase 2, contra la de `pg`.
 *
 * `create` debe devolver un repositorio vacío y aislado en cada llamada.
 */
export function paymentRepositoryContract(
  name: string,
  create: () => PaymentRepository,
): void {
  describe(`PaymentRepository contract: ${name}`, () => {
    let repository: PaymentRepository;

    beforeEach(() => {
      repository = create();
    });

    const saved = async (payment: Payment = pendingPayment()) =>
      valueOf(await repository.save(payment));

    describe('save', () => {
      it('save_NewPayment_ReturnsStoredPaymentAtInitialVersion', async () => {
        const payment = pendingPayment();

        const stored = await saved(payment);

        expect(stored.id).toBe(payment.id);
        expect(stored.version).toBe(INITIAL_PAYMENT_VERSION);
        expect((await repository.findById(payment.id))?.version).toBe(
          INITIAL_PAYMENT_VERSION,
        );
      });

      it('save_PaymentWithOtherVersion_StoresInitialVersion', async () => {
        const payment = pendingPayment(ARBITRARY_VERSION);

        const stored = await saved(payment);

        expect(stored.version).toBe(INITIAL_PAYMENT_VERSION);
        expect((await repository.findById(payment.id))?.version).toBe(
          INITIAL_PAYMENT_VERSION,
        );
        expect(payment.version).toBe(ARBITRARY_VERSION);
      });

      it('save_ExistingId_ReturnsPaymentAlreadyExistsAndKeepsStored', async () => {
        const payment = pendingPayment();
        await saved(payment);

        const other = payment.clone();
        other.apply('GATEWAY_AUTHORIZED');
        const error = errorOf(await repository.save(other));

        expect(error.code).toBe(PAYMENT_ERROR_CODE.ALREADY_EXISTS);
        expect((await repository.findById(payment.id))?.status).toBe(
          'CREATION_PENDING',
        );
      });

      it('save_ConcurrentSameId_OnlyOneSucceeds', async () => {
        const payment = pendingPayment();

        const results = await Promise.all([
          repository.save(payment),
          repository.save(payment.clone()),
        ]);

        expect(results.filter((result) => result.isOk())).toHaveLength(1);
      });

      it('save_MutateInputAfterwards_DoesNotAlterStored', async () => {
        const payment = pendingPayment();
        await saved(payment);

        payment.apply('GATEWAY_AUTHORIZED');

        expect((await repository.findById(payment.id))?.status).toBe(
          'CREATION_PENDING',
        );
      });

      it('save_MutateReturnedPayment_DoesNotAlterStored', async () => {
        const payment = pendingPayment();
        const stored = await saved(payment);

        stored.apply('GATEWAY_AUTHORIZED');

        expect((await repository.findById(payment.id))?.status).toBe(
          'CREATION_PENDING',
        );
      });
    });

    describe('findById', () => {
      it('findById_UnknownId_ReturnsNull', async () => {
        expect(await repository.findById(newId())).toBeNull();
      });

      it('findById_ExistingPayment_ReturnsCopyWithEveryField', async () => {
        const payment = valueOf(
          Payment.of(
            newId(),
            usd(AMOUNT_MINOR),
            PROVIDER,
            'AUTHORIZED',
            CREATED_AT,
            UPDATED_AT,
            INITIAL_PAYMENT_VERSION,
            PROVIDER_PAYMENT_ID,
            FAILURE_CODE,
          ),
        );
        await saved(payment);

        const found = await repository.findById(payment.id);

        expect(found).not.toBeNull();
        expect(found?.status).toBe('AUTHORIZED');
        expect(found?.provider).toBe(PROVIDER);
        expect(found?.provider_payment_id).toBe(PROVIDER_PAYMENT_ID);
        expect(found?.failure_code).toBe(FAILURE_CODE);
        expect(found?.money.equals(payment.money)).toBe(true);
        expect(found?.created_at).toStrictEqual(CREATED_AT);
        expect(found?.updated_at).toStrictEqual(UPDATED_AT);
      });

      it('findById_MutateReturnedPayment_DoesNotAlterStored', async () => {
        const payment = pendingPayment();
        await saved(payment);

        const found = await repository.findById(payment.id);
        found?.apply('GATEWAY_AUTHORIZED');

        expect((await repository.findById(payment.id))?.status).toBe(
          'CREATION_PENDING',
        );
      });

      it('findById_CalledTwice_ReturnsDistinctInstances', async () => {
        const payment = pendingPayment();
        await saved(payment);

        const first = await repository.findById(payment.id);
        const second = await repository.findById(payment.id);

        expect(first).not.toBe(second);
      });
    });

    describe('update', () => {
      it('update_CurrentVersion_PersistsChangesAndReturnsNextVersion', async () => {
        const payment = await saved();
        payment.apply('GATEWAY_AUTHORIZED');

        const updated = valueOf(await repository.update(payment));

        expect(updated.version).toBe(INITIAL_PAYMENT_VERSION + 1);
        expect(updated.status).toBe('AUTHORIZED');
        const found = await repository.findById(payment.id);
        expect(found?.version).toBe(INITIAL_PAYMENT_VERSION + 1);
        expect(found?.status).toBe('AUTHORIZED');
      });

      it('update_CurrentVersion_DoesNotChangeTheReceivedInstance', async () => {
        const payment = await saved();

        await repository.update(payment);

        expect(payment.version).toBe(INITIAL_PAYMENT_VERSION);
      });

      it('update_StaleVersion_ReturnsConflictAndKeepsStored', async () => {
        const payment = await saved();
        const stale = payment.clone();
        valueOf(await repository.update(payment));

        stale.apply('GATEWAY_AUTHORIZED');
        const error = errorOf(await repository.update(stale));

        expect(error.code).toBe(PAYMENT_ERROR_CODE.UPDATE_CONFLICT);
        expect((await repository.findById(payment.id))?.status).toBe(
          'CREATION_PENDING',
        );
      });

      it('update_UnknownId_ReturnsConflict', async () => {
        const error = errorOf(await repository.update(pendingPayment()));

        expect(error.code).toBe(PAYMENT_ERROR_CODE.UPDATE_CONFLICT);
      });

      it('update_ReusingTheOldInstance_ReturnsConflict', async () => {
        const payment = await saved();
        valueOf(await repository.update(payment));

        const error = errorOf(await repository.update(payment));

        expect(error.code).toBe(PAYMENT_ERROR_CODE.UPDATE_CONFLICT);
      });

      it('update_UsingTheReturnedInstance_Succeeds', async () => {
        const payment = await saved();
        const first = valueOf(await repository.update(payment));

        const second = valueOf(await repository.update(first));

        expect(second.version).toBe(INITIAL_PAYMENT_VERSION + 2);
      });

      it('update_MutateReturnedPayment_DoesNotAlterStored', async () => {
        const payment = await saved();
        const updated = valueOf(await repository.update(payment));

        updated.apply('GATEWAY_AUTHORIZED');

        expect((await repository.findById(payment.id))?.status).toBe(
          'CREATION_PENDING',
        );
      });

      it('update_ConcurrentSameVersion_OnlyOneSucceeds', async () => {
        const payment = await saved();

        const results = await Promise.all([
          repository.update(payment),
          repository.update(payment),
        ]);

        expect(results.filter((result) => result.isOk())).toHaveLength(1);
        expect((await repository.findById(payment.id))?.version).toBe(
          INITIAL_PAYMENT_VERSION + 1,
        );
      });

      it('update_InterleavedReadModifyWrite_PreventsLostUpdate', async () => {
        const payment = await saved();
        const readModifyWrite = async () => {
          const found = await repository.findById(payment.id);
          if (!found) {
            throw new Error(MISSING_PAYMENT_MESSAGE);
          }
          await nextMacrotask();
          found.apply('GATEWAY_AUTHORIZED');
          return repository.update(found);
        };

        const results = await Promise.all(
          Array.from({ length: WRITERS }, readModifyWrite),
        );

        const wins = results.filter((result) => result.isOk()).length;
        expect(wins).toBe(1);
        expect((await repository.findById(payment.id))?.version).toBe(
          INITIAL_PAYMENT_VERSION + wins,
        );
      });
    });
  });
}
