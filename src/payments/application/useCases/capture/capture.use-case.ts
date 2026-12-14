import { parseMoney } from '../../../../common/helpers/money.helper.js';
import { PaymentGateway } from '../../../../gateway/index.js';
import { UseCase } from '../../../../shared-kernel/application/interfaces/use-case.interface.js';
import { CurrencyId } from '../../../../shared-kernel/domain/value-objects/currency.js';
import { PaymentId } from '../../../domain/types/payment-id.type.js';
import { PaymentRepository } from '../../ports/payment-repository.port.js';
import { PAYMENT_USE_CASE_OUTCOME } from '../outcomes.type.js';
import { PaymentOperationRes } from '../payment-operation.type.js';

const CAPTURE_EVENT = 'CAPTURE_SUCCEEDED';
const PAYMENT_NOT_FOUND_MESSAGE =
  'The payment was not found, please, create it before trying to capture it.';

export type CapturePaymentReq = {
  paymentId: PaymentId;
  amount: string;
  currencyId: CurrencyId;
};

export type CapturePaymentRes = PaymentOperationRes;

export class CapturePaymentUseCase implements UseCase<
  CapturePaymentReq,
  CapturePaymentRes
> {
  constructor(
    private readonly repository: PaymentRepository,
    private readonly gateway: PaymentGateway,
  ) {}

  async execute(req: CapturePaymentReq): Promise<CapturePaymentRes> {
    const moneyRes = parseMoney(req.currencyId, req.amount);

    if (moneyRes.isErr()) {
      return {
        outcome: PAYMENT_USE_CASE_OUTCOME.VALIDATION_ERROR,
        paymentId: req.paymentId,
        reason: moneyRes.error.message,
      };
    }

    const payment = await this.repository.findById(req.paymentId);

    if (!payment) {
      return {
        outcome: PAYMENT_USE_CASE_OUTCOME.NOT_FOUND,
        paymentId: req.paymentId,
        reason: PAYMENT_NOT_FOUND_MESSAGE,
      };
    }

    // Se ensaya el evento sobre una copia: si el dominio ya sabe que es
    // imposible, no se llega a tocar el proveedor.
    const rehearsal = payment.clone().apply(CAPTURE_EVENT);

    if (rehearsal.result === 'INVALID') {
      return {
        outcome: PAYMENT_USE_CASE_OUTCOME.INVALID_TRANSITION,
        paymentId: payment.id,
        reason: rehearsal.reason,
        currentStatus: payment.status,
      };
    }

    const captureRes = await this.gateway.capture(
      {
        paymentId: payment.id,
        providerRef: payment.provider_payment_id!,
        amount: moneyRes.value,
      },
      new AbortController().signal,
    );

    if (captureRes.kind !== 'SUCCESS') {
      return {
        outcome: captureRes.kind,
        paymentId: payment.id,
        reason:
          captureRes.kind === 'REJECTED'
            ? captureRes.message
            : captureRes.reason,
        currentStatus: payment.status,
      };
    }

    const transition = payment.apply(CAPTURE_EVENT);

    // Ya estaba capturado: éxito idempotente, no hay nada que guardar.
    if (transition.result === 'NO_OP') {
      return {
        outcome: captureRes.kind,
        effect: transition.result,
        paymentId: payment.id,
        providerRef: payment.provider_payment_id ?? undefined,
        previousStatus: transition.previous,
        currentStatus: payment.status,
      };
    }

    const updatedPaymentRes = await this.repository.update(payment);

    if (updatedPaymentRes.isErr()) {
      return {
        outcome: 'RETRYABLE_ERROR',
        reason: updatedPaymentRes.error.message,
        paymentId: payment.id,
      };
    }

    const updatedPayment = updatedPaymentRes.value;

    return {
      outcome: captureRes.kind,
      effect: transition.result,
      paymentId: updatedPayment.id,
      providerRef: updatedPayment.provider_payment_id ?? undefined,
      previousStatus: transition.previous,
      currentStatus: updatedPayment.status,
    };
  }
}
