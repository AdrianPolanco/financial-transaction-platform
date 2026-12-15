import { UseCase } from '../../../../shared-kernel/application/interfaces/use-case.interface.js';
import { Payment } from '../../../domain/payment.entity.js';
import { PaymentId } from '../../../domain/types/payment-id.type.js';
import { PaymentRepository } from '../../ports/payment-repository.port.js';

export type GetPaymentReq = {
  paymentId: PaymentId;
};

/** Lectura pura: sin pago no hay nada que traducir, así que se devuelve `null`. */
export type GetPaymentRes = {
  payment: Payment | null;
};

export class GetPaymentUseCase implements UseCase<
  GetPaymentReq,
  GetPaymentRes
> {
  constructor(private readonly repository: PaymentRepository) {}

  async execute(req: GetPaymentReq): Promise<GetPaymentRes> {
    return { payment: await this.repository.findById(req.paymentId) };
  }
}
