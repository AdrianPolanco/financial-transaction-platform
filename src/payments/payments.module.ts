import { Module } from '@nestjs/common';
import { PAYMENT_ID_GENERATOR } from './application/ports/id-generator.port.js';
import { PAYMENT_REPOSITORY } from './application/ports/payment-repository.port.js';
import { InMemoryPaymentRepository } from './infrastructure/adapters/in-memory-payment-repository.adapter.js';
import { UuidV7IdGenerator } from '../shared-kernel/infrastructure/adapters/uuid-v7-id-generator.adapter.js';

@Module({
  providers: [
    { provide: PAYMENT_ID_GENERATOR, useClass: UuidV7IdGenerator },
    // Alcance por defecto (singleton): el repositorio en memoria guarda su estado en la
    // instancia. Con alcance por petición, cada petición vería un `Map` vacío.
    { provide: PAYMENT_REPOSITORY, useClass: InMemoryPaymentRepository },
  ],
  exports: [],
})
export class PaymentsModule {}
