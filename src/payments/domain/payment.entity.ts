import { isAfterDate, isFutureDate } from '../../common/helpers/date.helper.js';
import { err, ok } from '../../common/index.js';
import { Money } from '../../shared-kernel/domain/value-objects/money.js';
import { decideTransition } from './constants/transitions.constant.js';
import { PaymentInFutureError } from './errors/payment-in-future.error.js';
import { PaymentUpdatedBeforeCreationError } from './errors/payment-updated-before-creation.error.js';
import { TransitionResult } from './types/payment-events.type.js';
import { PaymentFailureCode } from './types/payment-failure-code.type.js';
import { PaymentId } from './types/payment-id.type.js';
import { PaymentProvider } from './types/payment-provider.type.js';
import { PaymentStatus } from './types/payment-status.type.js';
import { PaymentTransitionEvent } from './types/payment-transition-event.type.js';

export class Payment {
  private readonly created_at_value: Date;
  private readonly updated_at_value: Date;
  private readonly provider_payment_id_value: string | null;
  private readonly failure_code_value?: PaymentFailureCode | null;

  private constructor(
    private readonly id_value: PaymentId,
    private readonly money_value: Money,
    private status_value: PaymentStatus,
    private readonly provider_value: PaymentProvider,
    created_at_p: Date,
    options: {
      updated_at_p?: Date;
      provider_payment_id?: string;
      failure_code?: PaymentFailureCode;
    } = {},
  ) {
    this.created_at_value = new Date(created_at_p.getTime());
    this.updated_at_value = new Date(
      (options.updated_at_p ?? created_at_p).getTime(),
    );
    this.provider_payment_id_value = options.provider_payment_id ?? null;
    this.failure_code_value = options.failure_code ?? null;
  }

  get id() {
    return this.id_value;
  }
  get money() {
    return this.money_value;
  }
  get status() {
    return this.status_value;
  }
  get created_at() {
    return new Date(this.created_at_value.getTime());
  }
  get updated_at() {
    return new Date(this.updated_at_value.getTime());
  }
  get provider() {
    return this.provider_value;
  }
  get provider_payment_id() {
    return this.provider_payment_id_value;
  }
  get failure_code() {
    return this.failure_code_value;
  }

  public static create(
    id: PaymentId,
    money: Money,
    provider: PaymentProvider,
    created_at: Date,
  ) {
    if (isFutureDate(created_at)) {
      return err(new PaymentInFutureError(created_at, new Date()));
    }

    return ok(new Payment(id, money, 'CREATION_PENDING', provider, created_at));
  }

  public static of(
    id: PaymentId,
    money: Money,
    provider: PaymentProvider,
    status: PaymentStatus,
    created_at: Date,
    updated_at: Date,
    provider_payment_id: string | null = null,
    failure_code: PaymentFailureCode | null = null,
  ) {
    if (isFutureDate(created_at)) {
      return err(new PaymentInFutureError(created_at, new Date()));
    }

    if (isAfterDate(created_at, updated_at)) {
      return err(new PaymentUpdatedBeforeCreationError(created_at, updated_at));
    }

    return ok(
      new Payment(id, money, status, provider, created_at, {
        updated_at_p: updated_at,
        provider_payment_id: provider_payment_id ?? undefined,
        failure_code: failure_code ?? undefined,
      }),
    );
  }

  capture() {
    const tried_at = new Date();
    const result = decideTransition(this.status_value, 'CAPTURE_SUCCEEDED');

    return this.applyIfValid(result, tried_at);
  }

  cancel() {
    const tried_at = new Date();
    const result = decideTransition(this.status_value, 'CANCEL_SUCCEEDED');

    return this.applyIfValid(result, tried_at);
  }

  private applyIfValid(result: TransitionResult, tried_at: Date) {
    if (result.kind === 'APPLIED') {
      return this.applied(result, tried_at);
    }

    return this.notApplied(result, tried_at);
  }

  private notApplied(
    result: TransitionResult,
    tried_at: Date,
  ): PaymentTransitionEvent {
    return {
      paymentId: this.id_value,
      previous: this.status_value,
      tried_at,
      result: result.kind,
      ...(result.kind === 'INVALID' && { reason: result.reason }),
    };
  }

  private applied(
    result: TransitionResult,
    tried_at: Date,
  ): PaymentTransitionEvent {
    const transition: PaymentTransitionEvent = {
      paymentId: this.id_value,
      previous: this.status_value,
      tried_at,
      result: result.kind,
      ...(result.kind === 'APPLIED' && { next: result.next }),
    };

    if (transition.next) {
      this.status_value = transition.next;
    }

    return transition;
  }
}
