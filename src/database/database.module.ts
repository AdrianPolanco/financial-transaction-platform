import {
  Logger,
  Module,
  OnApplicationShutdown,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigurationModule } from '../configuration/configuration.module.js';
import { Pool, types as pgTypes } from 'pg';
import { ConfigService } from '@nestjs/config';
import { Env } from '../configuration/validation/getValidationSchemas.helper.js';
import {
  DATABASE_IDLE_TRANSACTION_SESSION_TIMEOUT_IN_MS,
  DATABASE_CONNECTION_TIMEOUT_IN_MS,
  DATABASE_IDLE_TIMEOUT_IN_MS,
  DATABASE_MAX_CONCURRENT_CONNECTIONS,
  DATABASE_URL,
  APPLICATION_NAME,
} from '../configuration/validation/schemas/index.js';
import { TransactionManager } from './application/ports/transaction-manager.port.js';
import { PgTransactionManager } from './infrastructure/adapters/transaction-manager.adapter.js';

// OID de BIGINT (int8) en PostgreSQL.
const INT8_OID = 20;
const parseBigintAsString = (value: string): string => value;

@Module({
  imports: [ConfigurationModule],
  providers: [
    {
      provide: Pool,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): Pool => {
        var databaseUrl = config.get(DATABASE_URL, { infer: true });
        var databaseConnectionTimeoutInMs = config.get(
          DATABASE_CONNECTION_TIMEOUT_IN_MS,
          { infer: true },
        );
        var databaseIdleConnectionTimoutinMs = config.get(
          DATABASE_IDLE_TIMEOUT_IN_MS,
          { infer: true },
        );
        var databaseMaxConcurrentConnections = config.get(
          DATABASE_MAX_CONCURRENT_CONNECTIONS,
          { infer: true },
        );
        var databaseIdleTransactionTimeoutInMs = config.get(
          DATABASE_IDLE_TRANSACTION_SESSION_TIMEOUT_IN_MS,
          { infer: true },
        );

        const pool = new Pool({
          connectionString: databaseUrl,
          connectionTimeoutMillis: databaseConnectionTimeoutInMs,
          idleTimeoutMillis: databaseIdleConnectionTimoutinMs,
          idle_in_transaction_session_timeout:
            databaseIdleTransactionTimeoutInMs,
          max: databaseMaxConcurrentConnections,
          application_name: APPLICATION_NAME,
          types: {
            // BIGINT (OID 20) llega como string para no perder precisión
            // por encima de 2^53 (ver docs de la base de datos).
            getTypeParser: ((oid: number, format?: 'text' | 'binary') =>
              oid === INT8_OID
                ? parseBigintAsString
                : (
                    pgTypes.getTypeParser as (
                      oid: number,
                      format?: 'text' | 'binary',
                    ) => (value: string) => unknown
                  )(oid, format)) as typeof pgTypes.getTypeParser,
          },
        });

        // Un cliente ocioso que falla (p. ej. Postgres se reinicia) emite
        // 'error' en el pool; sin listener, Node tumba el proceso. Se loguea
        // solo lo no sensible: nada de la URL (lleva usuario y contraseña).
        pool.on('error', (error: Error & { code?: string }) => {
          new Logger('Database').error({
            message: 'Idle PostgreSQL client error',
            errorName: error.name,
            errorMessage: error.message,
            errorCode: error.code,
            database: new URL(databaseUrl).pathname.slice(1),
            totalConnections: pool.totalCount,
            idleConnections: pool.idleCount,
            waitingRequests: pool.waitingCount,
          });
        });

        return pool;
      },
    },
    {
      provide: TransactionManager,
      useClass: PgTransactionManager,
    },
  ],
  exports: [Pool, TransactionManager],
})
export class DatabaseModule implements OnApplicationShutdown, OnModuleInit {
  constructor(private readonly pool: Pool) {}

  async onModuleInit() {
    await this.pool.query('SELECT 1');
  }

  async onApplicationShutdown() {
    await this.pool.end();
  }
}
