import { BusinessRuleError } from '../../../common/index.js';

export class PaymentUpdatedBeforeCreationError extends BusinessRuleError {
  constructor(createdAt: Date, updatedAt: Date) {
    super(
      `The payment is inconsistent: It was updated at ${updatedAt.toISOString()}
        but it was created at ${createdAt.toISOString()}`,
      { code: 'PAYMENT_UPDATED_BEFORE_CREATION' },
    );
  }
}
