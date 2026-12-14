import { PaymentGateway } from '../../../../gateway/index.js';
import { UseCase } from '../../../../shared-kernel/application/interfaces/use-case.interface.js';
import { PaymentId } from '../../../domain/types/payment-id.type.js';
import { PaymentRepository } from '../../ports/payment-repository.port.js';
import { PAYMENT_USE_CASE_OUTCOME } from '../outcomes.type.js';
import { PaymentOperationRes } from '../payment-operation.type.js';

const CANCEL_EVENT = 'CANCEL_SUCCEEDED';
const PAYMENT_NOT_FOUND_MESSAGE =
  'The payment was not found, please, create it before trying to cancel it.';

export type CancelPaymentReq = {
  paymentId: PaymentId;
};

export type CancelPaymentRes = PaymentOperationRes;

export class CancelPaymentUseCase implements UseCase<
  CancelPaymentReq,
  CancelPaymentRes
> {
  constructor(
    private readonly repository: PaymentRepository,
    private readonly gateway: PaymentGateway,
  ) {}

  async execute(req: CancelPaymentReq): Promise<CancelPaymentRes> {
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
    const rehearsal = payment.clone().apply(CANCEL_EVENT);

    if (rehearsal.result === 'INVALID') {
      return {
        outcome: PAYMENT_USE_CASE_OUTCOME.INVALID_TRANSITION,
        paymentId: payment.id,
        reason: rehearsal.reason,
        currentStatus: payment.status,
      };
    }

    const cancelRes = await this.gateway.cancel(
      {
        paymentId: payment.id,
        providerRef: payment.provider_payment_id!,
      },
      new AbortController().signal,
    );

    if (cancelRes.kind !== 'SUCCESS') {
      return {
        outcome: cancelRes.kind,
        paymentId: payment.id,
        reason:
          cancelRes.kind === 'REJECTED' ? cancelRes.message : cancelRes.reason,
        currentStatus: payment.status,
      };
    }

    const transition = payment.apply(CANCEL_EVENT);

    // Ya estaba cancelado: éxito idempotente, no hay nada que guardar.
    if (transition.result === 'NO_OP') {
      return {
        outcome: cancelRes.kind,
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
      outcome: cancelRes.kind,
      effect: transition.result,
      paymentId: updatedPayment.id,
      providerRef: updatedPayment.provider_payment_id ?? undefined,
      previousStatus: transition.previous,
      currentStatus: updatedPayment.status,
    };
  }
}
