import { Injectable } from '@nestjs/common';
import { v7 as uuidv7 } from 'uuid';
import { IdGenerator } from '../../application/ports/id-generator.port.js';

/**
 * UUID v7: lleva la hora en milisegundos en los primeros 48 bits, así que los
 * ids nuevos son casi secuenciales y los índices no se fragmentan como con un
 * v4. `uuid` mantiene el orden dentro del mismo milisegundo.
 *
 * Cada módulo lo registra con su propio token y su tipo de id marcado.
 */
@Injectable()
export class UuidV7IdGenerator<
  TId extends string = string,
> implements IdGenerator<TId> {
  next(): TId {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion
    return uuidv7() as TId;
  }
}
