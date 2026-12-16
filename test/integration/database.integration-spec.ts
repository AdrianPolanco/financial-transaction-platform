import { Logger } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import {
  PostgreSqlContainer,
  type StartedPostgreSqlContainer,
} from '@testcontainers/postgresql';
import type { Pool } from 'pg';

// Misma imagen que docker-compose.yml.
const POSTGRES_IMAGE = 'postgres:17.6-alpine';
// Distinta del valor por defecto ('test') para poder buscarla en los logs.
const CONTAINER_PASSWORD = 'integration-secret-pw';

// Postgres real y desechable por Testcontainers: no depende de `npm run db:up`
// ni de un servicio del CI, solo de que haya Docker.
describe('DatabaseModule (Testcontainers)', () => {
  let container: StartedPostgreSqlContainer;
  let moduleRef: TestingModule;
  let pool: Pool;

  beforeAll(async () => {
    container = await new PostgreSqlContainer(POSTGRES_IMAGE)
      .withPassword(CONTAINER_PASSWORD)
      .start();
  });

  afterAll(async () => {
    await container.stop();
  });

  beforeEach(async () => {
    // La config se valida al cargar el módulo: la URL del contenedor debe
    // estar en el entorno antes del import.
    vi.resetModules();
    vi.stubEnv('DATABASE_URL', container.getConnectionUri());
    const { DatabaseModule } = await import('../../src/database/index.js');
    const { Pool: PoolClass } = await import('pg');

    moduleRef = await Test.createTestingModule({
      imports: [DatabaseModule],
    }).compile();
    await moduleRef.init();
    pool = moduleRef.get(PoolClass);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    if (!pool.ended) {
      await moduleRef.close();
    }
  });

  it('query_SelectOne_ConfirmsConnection', async () => {
    const result = await pool.query<{ ok: number }>('SELECT 1 AS ok');

    expect(result.rows).toEqual([{ ok: 1 }]);
  });

  it('query_BigintBeyondSafeInteger_ArrivesAsStringWithoutLosingPrecision', async () => {
    const result = await pool.query<{ value: unknown }>(
      'SELECT 9007199254740993::bigint AS value',
    );

    expect(result.rows[0]?.value).toBe('9007199254740993');
  });

  it('close_AfterUse_EndsPoolWithoutOpenConnections', async () => {
    await pool.query('SELECT 1');

    await moduleRef.close();

    expect(pool.ended).toBe(true);
    expect(pool.totalCount).toBe(0);
  });

  it('error_IdleClientFails_IsLoggedWithoutLeakingCredentials', () => {
    const logError = vi
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    const error = Object.assign(new Error('terminating connection'), {
      code: '57P01',
    });

    expect(() => pool.emit('error', error)).not.toThrow();

    expect(logError).toHaveBeenCalledOnce();
    const logged = JSON.stringify(logError.mock.calls[0]);
    expect(logged).toContain('57P01');
    expect(logged).not.toContain(CONTAINER_PASSWORD);
    expect(logged).not.toContain('postgresql://');
  });
});
