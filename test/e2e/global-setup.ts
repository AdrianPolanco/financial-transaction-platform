import { PostgreSqlContainer } from '@testcontainers/postgresql';

// Misma imagen que docker-compose.yml.
const POSTGRES_IMAGE = 'postgres:17.6-alpine';

/**
 * Un Postgres desechable para toda la suite e2e: AppModule hace SELECT 1 al
 * arrancar. Así los e2e no dependen de `npm run db:up` ni del CI. Los workers
 * heredan `process.env`, por eso DATABASE_URL se fija aquí.
 */
export default async function setup() {
  const container = await new PostgreSqlContainer(POSTGRES_IMAGE).start();
  process.env['DATABASE_URL'] = container.getConnectionUri();

  return async () => {
    await container.stop();
  };
}
