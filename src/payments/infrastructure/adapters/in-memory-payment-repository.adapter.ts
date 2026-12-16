import { err, ok, Result } from '../../../common/result/result.js';
import { PaymentGateway } from '../../../gateway/index.js';
import { PaymentRepository } from '../../application/ports/payment-repository.port.js';
import { TransactionContext } from '../../application/ports/transaction-context.port.js';
import { PaymentAlreadyExistsError } from '../../domain/errors/payment-existing.error.js';
import { PaymentUpdateConflictError } from '../../domain/errors/payment-update-conflict.error.js';
import { Payment } from '../../domain/payment.entity.js';
import { PaymentId } from '../../domain/types/payment-id.type.js';

export class InMemoryPaymentRepository implements PaymentRepository {
  private readonly database: Map<PaymentId, Payment> = new Map();

  save(
    payment: Payment,
    _tx?: TransactionContext,
  ): Promise<Result<Payment, PaymentAlreadyExistsError>> {
    if (this.database.has(payment.id)) {
      return Promise.resolve(err(new PaymentAlreadyExistsError()));
    }

    const stored = payment.withInitialVersion();

    this.database.set(stored.id, stored);

    return Promise.resolve(ok(stored.clone()));
  }

  findById(id: PaymentId, _tx?: TransactionContext): Promise<Payment | null> {
    return Promise.resolve(this.database.get(id)?.clone() ?? null);
  }

  update(
    payment: Payment,
    _tx?: TransactionContext,
  ): Promise<Result<Payment, PaymentUpdateConflictError>> {
    const existing = this.database.get(payment.id);

    if (!existing || existing.version !== payment.version) {
      return Promise.resolve(err(new PaymentUpdateConflictError()));
    }

    const updated = payment.withNextVersion();

    this.database.set(updated.id, updated);

    return Promise.resolve(ok(updated.clone()));
  }
}
