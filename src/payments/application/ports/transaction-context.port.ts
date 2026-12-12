declare const TRANSACTION_CONTEXT_BRAND: unique symbol;

/**
 * Transacción en curso, opaca para la capa de aplicación.
 *
 * Los casos de uso y los puertos solo la reciben y la reenvían (`save(payment, tx)`);
 * no saben qué hay dentro. La marca impide pasar cualquier otro valor por error: un
 * tipo vacío (`{}`) aceptaría casi todo.
 *
 * Provisional (fase 1): el repositorio en memoria la ignora. En la fase 2 el
 * `TransactionManager` la crea a partir del client de `pg`, con un `as` en ese único
 * punto, y se decide si se propaga como parámetro explícito (este tipo) o con
 * `AsyncLocalStorage` (este tipo desaparece).
 */
export interface TransactionContext {
  readonly [TRANSACTION_CONTEXT_BRAND]: true;
}
