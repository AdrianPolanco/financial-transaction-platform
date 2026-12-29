import { Injectable, Logger } from '@nestjs/common';
import { AsyncLocalStorage } from 'node:async_hooks';
import { Pool, PoolClient, type QueryResult, type QueryResultRow } from 'pg';
import {
  TransactionManager,
  Tx,
} from '../../application/ports/transaction-manager.port.js';
import { AppErrorException } from '../../../common/http/app-error.exception.js';
import { UnavailableError, UnexpectedError } from '../../../common/index.js';

const CLIENT_UNAVAILABLE_MESSAGE = 'The client for Pg is not available.';
const NESTED_RUN_MESSAGE =
  'run() cannot be called inside another run(); pass the current tx instead.';
const FINISHED_TX_MESSAGE = 'The transaction has already finished.';
const ROLLED_BACK_COMMIT_MESSAGE =
  'The transaction was rolled back instead of committed.';
// SQLSTATE in_failed_sql_transaction: consecuencia de un error anterior.
const ABORTED_TRANSACTION_SQLSTATE = '25P02';

const unexpected = (message: string, cause?: unknown) =>
  new AppErrorException(new UnexpectedError(message, { cause }));

const isAbortedTransactionError = (error: unknown): boolean =>
  error instanceof Error &&
  'code' in error &&
  error.code === ABORTED_TRANSACTION_SQLSTATE;

/** Lo único que un repositorio puede hacer con la transacción. */
export interface PgQueryable {
  query<R extends QueryResultRow = QueryResultRow>(
    text: string,
    values?: unknown[],
  ): Promise<QueryResult<R>>;
}

@Injectable()
export class PgTransactionManager extends TransactionManager {
  private readonly logger = new Logger(PgTransactionManager.name);
  // Solo para detectar un run() anidado: el tx se sigue pasando como parámetro.
  private readonly activeTx = new AsyncLocalStorage<PgTx>();

  constructor(private readonly pool: Pool) {
    super();
  }

  async run<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
    // El trabajo diferido hereda el contexto: solo cuenta una tx sin cerrar.
    const outer = this.activeTx.getStore();
    if (outer && !outer.closed) {
      throw unexpected(NESTED_RUN_MESSAGE);
    }

    const poolClient = await this.pool.connect();
    let releaseError: Error | undefined = undefined;

    // Mientras está prestado, el pool no escucha al client: si la conexión
    // muere entre queries, un 'error' sin listener tumba el proceso.
    const onConnectionError = (error: Error) => {
      releaseError = error;
      this.logger.error({
        message: 'PostgreSQL client error during a transaction',
        errorName: error.name,
        errorMessage: error.message,
      });
    };
    poolClient.on('error', onConnectionError);

    try {
      await poolClient.query('BEGIN');

      const tx = new PgTx(poolClient);
      let result: T;
      try {
        result = await this.activeTx.run(tx, () => fn(tx));
      } finally {
        // Antes del COMMIT/ROLLBACK: lo que llegue después ya no es de esta tx.
        tx.close();
      }

      const commit = await poolClient.query('COMMIT');

      // En una transacción abortada (fn atrapó el error de una query),
      // Postgres responde al COMMIT con ROLLBACK y sin error.
      if (commit.command === 'ROLLBACK') {
        throw unexpected(ROLLED_BACK_COMMIT_MESSAGE, tx.queryError);
      }

      return result;
    } catch (e) {
      try {
        await poolClient.query('ROLLBACK');
      } catch (rollbackError) {
        releaseError =
          rollbackError instanceof Error
            ? rollbackError
            : new Error(String(rollbackError));
      }

      throw e;
    } finally {
      poolClient.release(releaseError);
      // Un client descartado conserva el listener: aún puede emitir al cerrarse.
      if (!releaseError) {
        poolClient.off('error', onConnectionError);
      }
    }
  }
}

export class PgTx implements Tx {
  readonly __brand = 'Tx' as const;
  readonly client: PgQueryable = {
    query: (text, values) => this.query(text, values),
  };
  private isClosed = false;
  private lastQueryError: unknown;

  constructor(private readonly poolClient: PoolClient) {}

  get closed(): boolean {
    return this.isClosed;
  }

  /** Último error de query que no sea consecuencia de otro anterior. */
  get queryError(): unknown {
    return this.lastQueryError;
  }

  close(): void {
    this.isClosed = true;
  }

  private async query<R extends QueryResultRow>(
    text: string,
    values?: unknown[],
  ): Promise<QueryResult<R>> {
    if (this.isClosed) {
      throw unexpected(FINISHED_TX_MESSAGE);
    }

    try {
      return await this.poolClient.query<R>(text, values);
    } catch (error) {
      if (!isAbortedTransactionError(error)) {
        this.lastQueryError = error;
      }
      throw error;
    }
  }
}

export function unwrapPgClient(tx: Tx): PgQueryable {
  if (!(tx instanceof PgTx)) {
    throw new AppErrorException(
      new UnavailableError(CLIENT_UNAVAILABLE_MESSAGE),
    );
  }
  if (tx.closed) {
    throw unexpected(FINISHED_TX_MESSAGE);
  }

  return tx.client;
}
