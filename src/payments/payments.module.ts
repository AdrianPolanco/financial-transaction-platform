import { Module } from '@nestjs/common';
import { PAYMENT_ID_GENERATOR } from './application/ports/id-generator.port.js';
import { UuidV7PaymentIdGenerator } from './infrastructure/uuid-v7-payment-id.generator.js';

@Module({
  providers: [
    { provide: PAYMENT_ID_GENERATOR, useClass: UuidV7PaymentIdGenerator },
  ],
  exports: [],
})
export class PaymentsModule {}
