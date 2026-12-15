import { isAfterDate, isFutureDate } from '../../common/helpers/date.helper.js';
import { err, ok, Result } from '../../common/index.js';
import { Clonable } from '../../common/utils/clonable.interface.js';
import { Money } from '../../shared-kernel/domain/value-objects/money.js';
import { INITIAL_PAYMENT_VERSION } from './constants/payment-version.constant.js';
import { decideTransition } from './constants/transitions.constant.js';
import { InvalidPaymentVersionError } from './errors/invalid-payment-version.error.js';
import { PaymentInFutureError } from './errors/payment-in-future.error.js';
import { PaymentUpdatedBeforeCreationError } from './errors/payment-updated-before-creation.error.js';
import { PaymentEvent, TransitionResult } from './types/payment-events.type.js';
import { PaymentFailureCode } from './types/payment-failure-code.type.js';
import { PaymentId } from './types/payment-id.type.js';
import { PaymentProvider } from '../../shared-kernel/domain/types/payment-provider.type.js';
import { PaymentStatus } from './types/payment-status.type.js';
import { PaymentTransitionEvent } from './types/payment-transition-event.type.js';

export class Payment implements Clonable<Payment> {
  private readonly created_at_value: Date;
  private updated_at_value: Date;
  private provider_payment_id_value: string | null;
  private readonly failure_code_value?: PaymentFailureCode | null;
  private readonly version_value: number;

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
      version?: number;
    } = {},
  ) {
    this.created_at_value = new Date(created_at_p.getTime());
    this.updated_at_value = new Date(
      (options.updated_at_p ?? created_at_p).getTime(),
    );
    this.provider_payment_id_value = options.provider_payment_id ?? null;
    this.failure_code_value = options.failure_code ?? null;
    this.version_value = options.version ?? INITIAL_PAYMENT_VERSION;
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
  get version() {
    return this.version_value;
  }

  public static create(
    id: PaymentId,
    money: Money,
    provider: PaymentProvider,
  ): Result<Payment> {
    return ok(new Payment(id, money, 'CREATION_PENDING', provider, new Date()));
  }

  public static of(
    id: PaymentId,
    money: Money,
    provider: PaymentProvider,
    status: PaymentStatus,
    created_at: Date,
    updated_at: Date,
    version: number,
    provider_payment_id: string | null = null,
    failure_code: PaymentFailureCode | null = null,
  ) {
    if (isFutureDate(created_at)) {
      return err(new PaymentInFutureError(created_at, new Date()));
    }

    if (isAfterDate(created_at, updated_at)) {
      return err(new PaymentUpdatedBeforeCreationError(created_at, updated_at));
    }

    if (!Number.isSafeInteger(version) || version < INITIAL_PAYMENT_VERSION) {
      return err(new InvalidPaymentVersionError(version));
    }

    return ok(
      new Payment(id, money, status, provider, created_at, {
        updated_at_p: updated_at,
        provider_payment_id: provider_payment_id ?? undefined,
        failure_code: failure_code ?? undefined,
        version,
      }),
    );
  }

  apply(event: PaymentEvent, providerRef?: string) {
    const tried_at = new Date();
    const result = decideTransition(this.status_value, event);

    return this.applyIfValid(result, tried_at, providerRef);
  }

  private applyIfValid(
    result: TransitionResult,
    tried_at: Date,
    providerRef?: string,
  ) {
    if (result.kind === 'APPLIED') {
      return this.applied(result, tried_at, providerRef);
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
    providerRef?: string,
  ): PaymentTransitionEvent {
    const transition: PaymentTransitionEvent = {
      paymentId: this.id_value,
      previous: this.status_value,
      tried_at,
      result: result.kind,
      ...(result.kind === 'APPLIED' && { next: result.next }),
    };

    if (transition.previous === 'CREATION_PENDING' && providerRef) {
      this.provider_payment_id_value = providerRef;
    }

    if (transition.next) {
      this.status_value = transition.next;
      this.updated_at_value = new Date();
    }

    return transition;
  }

  /** Copia independiente (mismo estado y misma versión); no comparte nada mutable. */
  clone(): Payment {
    return this.copyWithVersion(this.version_value);
  }

  /** Copia con la versión siguiente. La instancia actual no cambia. */
  withNextVersion(): Payment {
    return this.copyWithVersion(this.version_value + 1);
  }

  /** Copia con la versión inicial, para la primera inserción. */
  withInitialVersion(): Payment {
    return this.copyWithVersion(INITIAL_PAYMENT_VERSION);
  }

  private copyWithVersion(version: number): Payment {
    return new Payment(
      this.id_value,
      this.money_value,
      this.status_value,
      this.provider_value,
      this.created_at_value,
      {
        updated_at_p: this.updated_at_value,
        provider_payment_id: this.provider_payment_id_value ?? undefined,
        failure_code: this.failure_code_value ?? undefined,
        version,
      },
    );
  }
}
