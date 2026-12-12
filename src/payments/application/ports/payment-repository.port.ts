import { Result } from '../../../common/index.js';
import { PaymentAlreadyExistsError } from '../../domain/errors/payment-existing.error.js';
import { PaymentUpdateConflictError } from '../../domain/errors/payment-update-conflict.error.js';
import { Payment } from '../../domain/payment.entity.js';
import { PaymentId } from '../../domain/types/payment-id.type.js';
import { TransactionContext } from './transaction-context.port.js';

/** Token DI del repositorio de pagos (`PaymentRepository`). */
export const PAYMENT_REPOSITORY = Symbol('PAYMENT_REPOSITORY');

/**
 * Persistencia de pagos. Solo guarda y lee: las decisiones de negocio son del dominio
 * y de los casos de uso. Los fallos esperados se devuelven como `Result`; los de
 * infraestructura (conexión, timeout) se lanzan.
 *
 * Contrato (lo comprueba la misma suite contra todas las implementaciones):
 * - Nada de lo que devuelve comparte referencias con lo almacenado: modificar un
 *   `Payment` devuelto no altera el estado guardado hasta llamar a `update`.
 * - `version` es un entero >= 0. La inserta `save` con 0 y cada `update` correcto la
 *   incrementa en 1.
 * - `tx` es opcional hasta la fase 2. Si se pasa, la operación corre dentro de esa
 *   transacción; si no, por su cuenta.
 */
export interface PaymentRepository {
  /**
   * Inserta un pago nuevo. Siempre se guarda con la versión inicial (0), sea cual sea
   * la que traiga `payment`, porque es la primera inserción; devuelve el pago tal como
   * quedó guardado. Devuelve `Err(PaymentAlreadyExistsError)` si el id ya existe.
   */
  save(
    payment: Payment,
    tx?: TransactionContext,
  ): Promise<Result<Payment, PaymentAlreadyExistsError>>;

  /** Devuelve una copia del pago, o `null` si no existe. */
  findById(id: PaymentId, tx?: TransactionContext): Promise<Payment | null>;

  /**
   * Guarda los cambios solo si `payment.version` coincide con la almacenada, y devuelve
   * el pago con la versión incrementada (la instancia recibida no cambia): el llamador
   * debe seguir con la devuelta. Devuelve `Err(PaymentUpdateConflictError)` si la
   * versión no coincide o el pago no existe: no se distinguen, porque en SQL ambos
   * casos afectan a cero filas.
   */
  update(
    payment: Payment,
    tx?: TransactionContext,
  ): Promise<Result<Payment, PaymentUpdateConflictError>>;
}
