import { resolve } from 'node:path';
import {
  GenericContainer,
  Network,
  Wait,
  type StartedNetwork,
} from 'testcontainers';
import {
  PostgreSqlContainer,
  type StartedPostgreSqlContainer,
} from '@testcontainers/postgresql';

// Mismas imágenes que docker-compose.yml.
const POSTGRES_IMAGE = 'postgres:17.6-alpine';
const FLYWAY_IMAGE = 'flyway/flyway:11';
const POSTGRES_ALIAS = 'postgres';
const DEFAULT_MIGRATIONS_DIR = 'db/migrations';

export type MigratedPostgres = {
  /** URI de conexión del Postgres, ya con todas las migraciones aplicadas. */
  connectionUri: string;
  stop: () => Promise<void>;
};

/**
 * Postgres desechable con `db/migrations` aplicadas por Flyway real (misma
 * herramienta y mismo orden que local y producción: V* y luego R__*). Solo
 * necesita Docker, así que corre igual en local y en CI. Si una migración
 * falla, lanza con la salida de Flyway.
 */
export async function startMigratedPostgres(
  migrationsDir: string = DEFAULT_MIGRATIONS_DIR,
): Promise<MigratedPostgres> {
  const network: StartedNetwork = await new Network().start();
  let postgres: StartedPostgreSqlContainer | undefined;

  try {
    postgres = await new PostgreSqlContainer(POSTGRES_IMAGE)
      .withNetwork(network)
      .withNetworkAliases(POSTGRES_ALIAS)
      .start();

    // Flyway termina solo (one-shot). Los scripts se copian al contenedor en
    // vez de montarse, para no depender de rutas del anfitrión.
    const flywayOutput: string[] = [];
    const flyway = await new GenericContainer(FLYWAY_IMAGE)
      .withNetwork(network)
      .withCopyDirectoriesToContainer([
        { source: resolve(migrationsDir), target: '/flyway/sql' },
      ])
      .withEnvironment({
        FLYWAY_URL: `jdbc:postgresql://${POSTGRES_ALIAS}:5432/${postgres.getDatabase()}`,
        FLYWAY_USER: postgres.getUsername(),
        FLYWAY_PASSWORD: postgres.getPassword(),
        FLYWAY_LOCATIONS: 'filesystem:/flyway/sql',
        FLYWAY_GROUP: 'false',
        FLYWAY_CLEAN_DISABLED: 'true',
      })
      .withLogConsumer((stream) => {
        stream.on('data', (line: Buffer | string) =>
          flywayOutput.push(String(line).trimEnd()),
        );
      })
      .withCommand(['migrate'])
      .withWaitStrategy(Wait.forOneShotStartup())
      .start()
      .catch((error: unknown) => {
        throw new Error(
          `Flyway no pudo aplicar las migraciones de ${migrationsDir}: ${String(error)}\n${flywayOutput.join('\n')}`,
        );
      });
    await flyway.stop();
  } catch (error) {
    await postgres?.stop();
    await network.stop();
    throw error;
  }

  return {
    connectionUri: postgres.getConnectionUri(),
    stop: async () => {
      await postgres.stop();
      await network.stop();
    },
  };
}
