import { Module } from '@nestjs/common';
import { GatewayModule } from '../gateway/gateway.module.js';
import { PAYMENT_GATEWAY, type PaymentGateway } from '../gateway/index.js';
import { UuidV7IdGenerator } from '../shared-kernel/infrastructure/adapters/uuid-v7-id-generator.adapter.js';
import { PAYMENT_ID_GENERATOR } from './application/ports/id-generator.port.js';
import {
  PAYMENT_REPOSITORY,
  type PaymentRepository,
} from './application/ports/payment-repository.port.js';
import { CancelPaymentUseCase } from './application/useCases/cancel/cancel.use-case.js';
import { CapturePaymentUseCase } from './application/useCases/capture/capture.use-case.js';
import { CreatePaymentUseCase } from './application/useCases/create/create-payment.use-case.js';
import { GetPaymentUseCase } from './application/useCases/get/get-payment.use-case.js';
import type { PaymentId } from './domain/types/payment-id.type.js';
import { InMemoryPaymentRepository } from './infrastructure/adapters/in-memory-payment-repository.adapter.js';
import { PaymentsController } from './presentation/payments.controller.js';
import type { IdGenerator } from '../shared-kernel/application/ports/id-generator.port.js';

@Module({
  imports: [GatewayModule],
  controllers: [PaymentsController],
  providers: [
    { provide: PAYMENT_ID_GENERATOR, useClass: UuidV7IdGenerator },
    // Alcance por defecto (singleton): el repositorio en memoria guarda su estado en la
    // instancia. Con alcance por petición, cada petición vería un `Map` vacío.
    { provide: PAYMENT_REPOSITORY, useClass: InMemoryPaymentRepository },
    // Los casos de uso son clases sin decoradores: se construyen con una fábrica
    // para que dependan de los puertos (tokens) y no de implementaciones.
    {
      provide: CreatePaymentUseCase,
      inject: [PAYMENT_ID_GENERATOR, PAYMENT_REPOSITORY, PAYMENT_GATEWAY],
      useFactory: (
        generator: IdGenerator<PaymentId>,
        repository: PaymentRepository,
        gateway: PaymentGateway,
      ) => new CreatePaymentUseCase(generator, repository, gateway),
    },
    {
      provide: CapturePaymentUseCase,
      inject: [PAYMENT_REPOSITORY, PAYMENT_GATEWAY],
      useFactory: (repository: PaymentRepository, gateway: PaymentGateway) =>
        new CapturePaymentUseCase(repository, gateway),
    },
    {
      provide: CancelPaymentUseCase,
      inject: [PAYMENT_REPOSITORY, PAYMENT_GATEWAY],
      useFactory: (repository: PaymentRepository, gateway: PaymentGateway) =>
        new CancelPaymentUseCase(repository, gateway),
    },
    {
      provide: GetPaymentUseCase,
      inject: [PAYMENT_REPOSITORY],
      useFactory: (repository: PaymentRepository) =>
        new GetPaymentUseCase(repository),
    },
  ],
})
export class PaymentsModule {}
