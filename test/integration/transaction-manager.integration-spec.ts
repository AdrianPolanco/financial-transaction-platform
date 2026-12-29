import {
  PostgreSqlContainer,
  type StartedPostgreSqlContainer,
} from '@testcontainers/postgresql';
import { Test } from '@nestjs/testing';
import { Pool, type PoolClient } from 'pg';
import { AppErrorException } from '../../src/common/http/app-error.exception.js';
import { ErrorCode, ErrorKind } from '../../src/common/index.js';
import type { Tx } from '../../src/database/application/ports/transaction-manager.port.js';
import {
  PgTransactionManager,
  unwrapPgClient,
} from '../../src/database/infrastructure/adapters/transaction-manager.adapter.js';

// Misma imagen que docker-compose.yml.
const POSTGRES_IMAGE = 'postgres:17.6-alpine';
const MAX_CONNECTIONS = 2;
const CONNECTION_TIMEOUT_IN_MS = 2_000;

const insertProbe = (tx: Tx, id: number) =>
  unwrapPgClient(tx).query('INSERT INTO tx_probe (id) VALUES ($1)', [id]);

const backendPid = async (tx: Tx): Promise<number> => {
  const { rows } = await unwrapPgClient(tx).query<{ pid: number }>(
    'SELECT pg_backend_pid() AS pid',
  );
  return rows[0]!.pid;
};

describe('PgTransactionManager (Testcontainers)', () => {
  let container: StartedPostgreSqlContainer;
  let pool: Pool;
  /** Conexión aparte: ve solo lo que de verdad quedó confirmado. */
  let observer: Pool;
  let manager: PgTransactionManager;

  beforeAll(async () => {
    container = await new PostgreSqlContainer(POSTGRES_IMAGE).start();
    observer = new Pool({ connectionString: container.getConnectionUri() });
    await observer.query('CREATE TABLE tx_probe (id int PRIMARY KEY)');
    // Se valida en el COMMIT, no en el INSERT: sirve para hacer fallar el COMMIT.
    await observer.query(
      `CREATE TABLE tx_deferred (
         id int,
         CONSTRAINT tx_deferred_unique UNIQUE (id) DEFERRABLE INITIALLY DEFERRED
       )`,
    );
  });

  afterAll(async () => {
    await observer.end();
    await container.stop();
  });

  beforeEach(async () => {
    await observer.query('TRUNCATE tx_probe, tx_deferred');
    pool = new Pool({
      connectionString: container.getConnectionUri(),
      max: MAX_CONNECTIONS,
      connectionTimeoutMillis: CONNECTION_TIMEOUT_IN_MS,
    });
    manager = new PgTransactionManager(pool);
  });

  afterEach(async () => {
    await pool.end();
  });

  const committedIds = async (): Promise<number[]> => {
    const { rows } = await observer.query<{ id: number }>(
      'SELECT id FROM tx_probe ORDER BY id',
    );
    return rows.map((row) => row.id);
  };

  const expectAllClientsReturned = () => {
    expect(pool.idleCount).toBe(pool.totalCount);
    expect(pool.waitingCount).toBe(0);
  };

  describe('run', () => {
    it('run_CallbackSucceeds_CommitsAndReturnsItsValue', async () => {
      const result = await manager.run(async (tx) => {
        await insertProbe(tx, 1);
        // Antes del COMMIT, otra conexión no ve la fila.
        expect(await committedIds()).toEqual([]);
        return 'done';
      });

      expect(result).toBe('done');
      expect(await committedIds()).toEqual([1]);
      expectAllClientsReturned();
    });

    it('run_CallbackThrows_RollsBackAndRethrowsTheSameError', async () => {
      const failure = new Error('boom');

      const running = manager.run(async (tx) => {
        await insertProbe(tx, 1);
        throw failure;
      });

      await expect(running).rejects.toBe(failure);
      expect(await committedIds()).toEqual([]);
      expectAllClientsReturned();
    });

    it('run_QueryFails_RollsBackPreviousWritesAndLeavesClientUsable', async () => {
      let failedPid: number | undefined;

      const running = manager.run(async (tx) => {
        failedPid = await backendPid(tx);
        await insertProbe(tx, 1);
        await insertProbe(tx, 1);
      });

      await expect(running).rejects.toMatchObject({ code: '23505' });
      expect(await committedIds()).toEqual([]);
      expectAllClientsReturned();
      // La misma conexión vuelve sin la transacción abortada.
      await manager.run(async (tx) => {
        expect(await backendPid(tx)).toBe(failedPid);
        await insertProbe(tx, 2);
      });
      expect(await committedIds()).toEqual([2]);
    });

    it('run_CommitFails_RejectsAndReturnsClient', async () => {
      const running = manager.run(async (tx) => {
        await unwrapPgClient(tx).query(
          'INSERT INTO tx_deferred (id) VALUES (1), (1)',
        );
      });

      await expect(running).rejects.toMatchObject({ code: '23505' });
      const { rows } = await observer.query('SELECT id FROM tx_deferred');
      expect(rows).toEqual([]);
      expectAllClientsReturned();
    });

    it('run_RepeatedFailuresBeyondPoolSize_DoesNotLeakClients', async () => {
      for (let attempt = 0; attempt < MAX_CONNECTIONS * 3; attempt++) {
        await expect(
          manager.run(() => Promise.reject(new Error('boom'))),
        ).rejects.toThrow('boom');
      }

      await expect(manager.run((tx) => backendPid(tx))).resolves.toEqual(
        expect.any(Number),
      );
      expectAllClientsReturned();
    });

    it('run_RollbackFails_DiscardsClientAndRethrowsOriginalError', async () => {
      const failure = new Error('boom');
      // Client y BEGIN reales; solo se simula que el ROLLBACK falla.
      pool.once('acquire', (client: PoolClient) => {
        const query = client.query.bind(client);
        Object.assign(client, {
          query: (text: string) =>
            text === 'ROLLBACK'
              ? Promise.reject(new Error('rollback failed'))
              : query(text),
        });
      });

      const running = manager.run(() => Promise.reject(failure));

      await expect(running).rejects.toBe(failure);
      expect(pool.totalCount).toBe(0);
    });

    it('run_TwoConcurrentTransactions_UseDifferentClientsAndStayIsolated', async () => {
      // Ninguna avanza hasta que las dos estén abiertas a la vez.
      let release!: () => void;
      const bothOpen = new Promise<void>((resolve) => {
        release = resolve;
      });
      let open = 0;
      const arrive = async () => {
        open += 1;
        if (open === 2) release();
        await bothOpen;
      };
      let committedPid: number | undefined;
      let rolledBackPid: number | undefined;

      const committed = manager.run(async (tx) => {
        committedPid = await backendPid(tx);
        await insertProbe(tx, 1);
        await arrive();
      });
      const rolledBack = manager.run(async (tx) => {
        rolledBackPid = await backendPid(tx);
        await insertProbe(tx, 2);
        await arrive();
        throw new Error('boom');
      });
      const outcomes = await Promise.allSettled([committed, rolledBack]);

      expect(outcomes.map((outcome) => outcome.status)).toEqual([
        'fulfilled',
        'rejected',
      ]);
      expect(committedPid).not.toBe(rolledBackPid);
      expect(await committedIds()).toEqual([1]);
      expectAllClientsReturned();
    });

    it('run_ConnectionKilledWhileIdleInTransaction_RejectsAndPoolRecovers', async () => {
      const running = manager.run(async (tx) => {
        const client = unwrapPgClient(tx);
        await client.query(
          "SET LOCAL idle_in_transaction_session_timeout = '100ms'",
        );
        // Trabajo fuera de la base: Postgres cierra la sesión mientras tanto.
        await new Promise((resolve) => setTimeout(resolve, 500));
        await client.query('SELECT 1');
      });

      await expect(running).rejects.toThrow();
      await expect(manager.run((tx) => backendPid(tx))).resolves.toEqual(
        expect.any(Number),
      );
    });

    it('run_CallbackSwallowsQueryError_RejectsInsteadOfReportingCommit', async () => {
      const running = manager.run(async (tx) => {
        await insertProbe(tx, 1);
        await insertProbe(tx, 1).catch(() => undefined);
        // Falla con 25P02: no debe tapar el error original.
        await insertProbe(tx, 2).catch(() => undefined);
        return 'done';
      });

      await expect(running).rejects.toMatchObject({
        message: expect.stringContaining('rolled back') as unknown,
        error: { cause: { code: '23505' } },
      });
      expect(await committedIds()).toEqual([]);
      expectAllClientsReturned();
    });

    it('run_QueryRecoveredWithSavepoint_Commits', async () => {
      await manager.run(async (tx) => {
        const client = unwrapPgClient(tx);
        await insertProbe(tx, 1);
        await client.query('SAVEPOINT before_duplicate');
        await insertProbe(tx, 1).catch(() =>
          client.query('ROLLBACK TO SAVEPOINT before_duplicate'),
        );
        await insertProbe(tx, 2);
      });

      expect(await committedIds()).toEqual([1, 2]);
    });

    it('run_Nested_RejectsWithoutTakingAnotherClient', async () => {
      const singleClientPool = new Pool({
        connectionString: container.getConnectionUri(),
        max: 1,
      });
      const single = new PgTransactionManager(singleClientPool);

      try {
        await single.run(async (tx) => {
          await expect(single.run(() => Promise.resolve())).rejects.toThrow(
            'inside another run',
          );
          expect(singleClientPool.waitingCount).toBe(0);
          await insertProbe(tx, 1);
        });
      } finally {
        await singleClientPool.end();
      }

      expect(await committedIds()).toEqual([1]);
    });

    it('run_DeferredWorkAfterOuterEnds_OpensNewTransaction', async () => {
      let start!: () => void;
      const outerEnded = new Promise<void>((resolve) => {
        start = resolve;
      });
      let deferred: Promise<unknown> | undefined;

      await manager.run(() => {
        // Hereda el contexto de la transacción externa.
        deferred = outerEnded.then(() =>
          manager.run((tx) => insertProbe(tx, 1)),
        );
        return Promise.resolve();
      });
      start();
      await deferred;

      expect(await committedIds()).toEqual([1]);
    });
  });

  describe('unwrapPgClient', () => {
    it('unwrapPgClient_TxFromRun_ReturnsClientInsideTheTransaction', async () => {
      await manager.run(async (tx) => {
        const client = unwrapPgClient(tx);

        expect(unwrapPgClient(tx)).toBe(client);
        // now() queda fijo dentro de una transacción; el reloj sigue avanzando.
        const first = await client.query<{ at: string }>(
          'SELECT now()::text AS at',
        );
        await client.query('SELECT pg_sleep(0.01)');
        const second = await client.query<{ at: string }>(
          'SELECT now()::text AS at',
        );
        expect(second.rows[0]?.at).toBe(first.rows[0]?.at);
      });
    });

    it('unwrapPgClient_TxAfterRunEnds_Throws', async () => {
      const finished: Tx[] = [];
      await manager.run((tx) => Promise.resolve(finished.push(tx)));
      await expect(
        manager.run((tx) => {
          finished.push(tx);
          return Promise.reject(new Error('boom'));
        }),
      ).rejects.toThrow('boom');

      expect(finished).toHaveLength(2);
      for (const tx of finished) {
        expect(() => unwrapPgClient(tx)).toThrow('already finished');
      }
    });

    it('query_ClientKeptAfterRunEnds_RejectsWithoutExecuting', async () => {
      const client = await manager.run((tx) =>
        Promise.resolve(unwrapPgClient(tx)),
      );

      await expect(
        client.query('INSERT INTO tx_probe (id) VALUES (1)'),
      ).rejects.toThrow('already finished');
      expect(await committedIds()).toEqual([]);
    });

    it('unwrapPgClient_ForeignTx_ThrowsUnavailableError', () => {
      const foreignTx: Tx = { __brand: 'Tx' };

      let thrown: unknown;
      try {
        unwrapPgClient(foreignTx);
      } catch (error) {
        thrown = error;
      }

      expect(thrown).toBeInstanceOf(AppErrorException);
      expect(thrown).toHaveProperty('error.kind', ErrorKind.Unavailable);
      expect(thrown).toHaveProperty('error.code', ErrorCode.Unavailable);
    });
  });

  describe('DatabaseModule', () => {
    afterEach(() => {
      vi.unstubAllEnvs();
    });

    it('run_ManagerResolvedFromDatabaseModule_ExecutesQuery', async () => {
      vi.resetModules();
      vi.stubEnv('DATABASE_URL', container.getConnectionUri());
      const { DatabaseModule, TransactionManager } =
        await import('../../src/database/index.js');
      const { unwrapPgClient: unwrap } =
        await import('../../src/database/infrastructure/adapters/transaction-manager.adapter.js');
      const moduleRef = await Test.createTestingModule({
        imports: [DatabaseModule],
      }).compile();

      try {
        const resolved = moduleRef.get(TransactionManager);

        const value = await resolved.run(async (tx) => {
          const { rows } = await unwrap(tx).query<{ ok: number }>(
            'SELECT 1 AS ok',
          );
          return rows[0]?.ok;
        });

        expect(value).toBe(1);
      } finally {
        await moduleRef.close();
      }
    });
  });
});
