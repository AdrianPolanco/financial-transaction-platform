import { Injectable } from '@nestjs/common';
import { v7 as uuidv7 } from 'uuid';
import { IdGenerator } from '../application/ports/id-generator.port.js';
import { PaymentId } from '../domain/types/payment-id.type.js';

/**
 * UUID v7: lleva la hora en milisegundos en los primeros 48 bits, así que los
 * ids nuevos son casi secuenciales y el índice (client_id, created_at, id) no
 * se fragmenta como con un v4. `uuid` mantiene el orden dentro del mismo
 * milisegundo.
 */
@Injectable()
export class UuidV7PaymentIdGenerator implements IdGenerator<PaymentId> {
  next(): PaymentId {
    // Único punto donde un string pasa a PaymentId: aquí nace el id.
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion
    return uuidv7() as PaymentId;
  }
}
