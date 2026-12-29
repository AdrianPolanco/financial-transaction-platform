export interface Tx {
  readonly __brand: 'Tx';
}

/**
 * `tx` solo es válido mientras `fn` se ejecuta. `run` no se anida: quien necesite
 * la transacción en curso recibe `tx` como parámetro.
 */
export abstract class TransactionManager {
  abstract run<T>(fn: (tx: Tx) => Promise<T>): Promise<T>;
}
