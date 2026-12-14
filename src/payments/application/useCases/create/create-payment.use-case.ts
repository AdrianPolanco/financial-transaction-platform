import { PaymentGateway } from '../../../../gateway/index.js';
import { UseCase } from '../../../../shared-kernel/application/interfaces/use-case.interface.js';
import { IdGenerator } from '../../../../shared-kernel/application/ports/id-generator.port.js';
import {
  Currency,
  CurrencyId,
} from '../../../../shared-kernel/domain/value-objects/currency.js';
import { Money } from '../../../../shared-kernel/domain/value-objects/money.js';
import { Payment } from '../../../domain/payment.entity.js';
import {
  PaymentEvent,
  TransitionResultKind,
} from '../../../domain/types/payment-events.type.js';
import { PaymentId } from '../../../domain/types/payment-id.type.js';
import { PaymentStatus } from '../../../domain/types/payment-status.type.js';
import { PaymentRepository } from '../../ports/payment-repository.port.js';
import { PaymentUseCaseOutcome } from '../outcomes.type.js';

export type CreatePaymentRes = {
  outcome: PaymentUseCaseOutcome;
  reason?: string;
  providerRef?: string;
  paymentId?: PaymentId;
  effect?: TransitionResultKind;
  previousStatus?: PaymentStatus;
  currentStatus?: PaymentStatus;
  money?: Money;
  createdAt?: Date;
};

export type CreatePaymentReq = {
  amount: string;
  currencyId: CurrencyId;
};

export class CreatePayment implements UseCase<
  CreatePaymentReq,
  CreatePaymentRes
> {
  private readonly resultToEventsMap = {
    SUCCESS: 'GATEWAY_AUTHORIZED',
    REJECTED: 'GATEWAY_REJECTED',
    UNCERTAIN: 'GATEWAY_UNCERTAIN',
  } as const satisfies Record<
    'SUCCESS' | 'REJECTED' | 'UNCERTAIN',
    PaymentEvent
  >;

  constructor(
    private readonly generator: IdGenerator<PaymentId>,
    private readonly repository: PaymentRepository,
    private readonly gateway: PaymentGateway,
  ) {}

  async execute(req: CreatePaymentReq): Promise<CreatePaymentRes> {
    const currencyRes = Currency.of(req.currencyId);

    if (currencyRes.isErr()) {
      return {
        outcome: 'VALIDATION_ERROR',
        reason: currencyRes.error.message,
        effect: 'INVALID',
      };
    }

    const currency = currencyRes.value;

    const moneyRes = Money.fromDecimalString(req.amount, currency);

    if (moneyRes.isErr()) {
      return {
        outcome: 'VALIDATION_ERROR',
        reason: moneyRes.error.message,
        effect: 'INVALID',
      };
    }

    const money = moneyRes.value;

    const paymentId = this.generator.next();

    const paymentRes = Payment.create(
      paymentId,
      money,
      this.gateway.providerCode,
    );

    if (paymentRes.isErr()) {
      return {
        outcome: 'VALIDATION_ERROR',
        reason: paymentRes.error.message,
        effect: 'INVALID',
      };
    }

    const payment = paymentRes.value;

    const paymentPersistedRes = await this.repository.save(payment);

    if (paymentPersistedRes.isErr()) {
      return {
        outcome: 'REJECTED',
        reason: paymentPersistedRes.error.message,
        effect: 'INVALID',
      };
    }

    const persistedPayment = paymentPersistedRes.value;

    const abortController = new AbortController();

    const gatewayResult = await this.gateway.create(
      { paymentId: persistedPayment.id, amount: persistedPayment.money },
      abortController.signal,
    );

    if (gatewayResult.kind === 'RETRYABLE_ERROR') {
      return {
        outcome: gatewayResult.kind,
        reason: 'There was an unexpected error while processing your payment.',
        paymentId: persistedPayment.id,
        effect: 'INVALID',
      };
    }

    const transition = persistedPayment.apply(
      this.resultToEventsMap[gatewayResult.kind],
      gatewayResult.kind === 'SUCCESS'
        ? gatewayResult.data.providerRef
        : undefined,
    );
    const updatedPaymentRes = await this.repository.update(persistedPayment);

    if (updatedPaymentRes.isErr()) {
      return {
        outcome: 'RETRYABLE_ERROR',
        reason: updatedPaymentRes.error.message,
      };
    }

    const updatedPayment = updatedPaymentRes.value;

    return {
      outcome: gatewayResult.kind,
      reason: transition.reason,
      providerRef: updatedPayment.provider_payment_id!,
      paymentId: updatedPayment.id,
      effect: transition.result,
      previousStatus: transition.previous,
      currentStatus: updatedPayment.status,
      money: updatedPayment.money,
      createdAt: updatedPayment.created_at,
    };
  }
}
