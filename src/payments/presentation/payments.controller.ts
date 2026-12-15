import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
} from '@nestjs/common';
import { DEFAULT_API_VERSION } from '../../configure.app.js';
import { type Result, err, ok } from '../../common/index.js';
import { CancelPaymentUseCase } from '../application/useCases/cancel/cancel.use-case.js';
import { CapturePaymentUseCase } from '../application/useCases/capture/capture.use-case.js';
import { CreatePaymentUseCase } from '../application/useCases/create/create-payment.use-case.js';
import { GetPaymentUseCase } from '../application/useCases/get/get-payment.use-case.js';
import { PaymentNotFoundError } from '../domain/errors/payment-not-found.error.js';
import type { PaymentId } from '../domain/types/payment-id.type.js';
import {
  type CapturePaymentBody,
  type CreatePaymentBody,
  capturePaymentSchema,
  createPaymentSchema,
  paymentIdSchema,
} from './payments.schemas.js';
import {
  type CreatedPaymentView,
  type PaymentOperationView,
  type PaymentView,
  presentCreate,
  presentOperation,
  toPaymentView,
} from './payments.presenter.js';

const PAYMENTS_PATH = 'payments';
const ID_PARAM = 'id';

@Controller({ path: PAYMENTS_PATH, version: DEFAULT_API_VERSION })
export class PaymentsController {
  constructor(
    private readonly createPayment: CreatePaymentUseCase,
    private readonly capturePayment: CapturePaymentUseCase,
    private readonly cancelPayment: CancelPaymentUseCase,
    private readonly getPayment: GetPaymentUseCase,
  ) {}

  @Post()
  async create(
    @Body({ schema: createPaymentSchema }) body: CreatePaymentBody,
  ): Promise<Result<CreatedPaymentView>> {
    return presentCreate(await this.createPayment.execute(body));
  }

  @Get(`:${ID_PARAM}`)
  async get(
    @Param(ID_PARAM, { schema: paymentIdSchema }) paymentId: PaymentId,
  ): Promise<Result<PaymentView>> {
    const { payment } = await this.getPayment.execute({ paymentId });
    return payment
      ? ok(toPaymentView(payment))
      : err(new PaymentNotFoundError(`Payment ${paymentId} was not found.`));
  }

  @Post(`:${ID_PARAM}/capture`)
  @HttpCode(HttpStatus.OK)
  async capture(
    @Param(ID_PARAM, { schema: paymentIdSchema }) paymentId: PaymentId,
    @Body({ schema: capturePaymentSchema }) body: CapturePaymentBody,
  ): Promise<Result<PaymentOperationView>> {
    return presentOperation(
      await this.capturePayment.execute({ paymentId, ...body }),
    );
  }

  @Post(`:${ID_PARAM}/cancel`)
  @HttpCode(HttpStatus.OK)
  async cancel(
    @Param(ID_PARAM, { schema: paymentIdSchema }) paymentId: PaymentId,
  ): Promise<Result<PaymentOperationView>> {
    return presentOperation(await this.cancelPayment.execute({ paymentId }));
  }
}
