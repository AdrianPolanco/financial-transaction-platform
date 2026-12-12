import { Module } from '@nestjs/common';
import { PAYMENT_ID_GENERATOR } from './application/ports/id-generator.port.js';
import { UuidV7IdGenerator } from '../shared-kernel/infrastructure/adapters/uuid-v7-id-generator.adapter.js';

@Module({
  providers: [{ provide: PAYMENT_ID_GENERATOR, useClass: UuidV7IdGenerator }],
  exports: [],
})
export class PaymentsModule {}
