import { z } from 'zod';

export const DATABASE_URL = 'DATABASE_URL';
export const DATABASE_CONNECTION_TIMEOUT_IN_MS =
  'DATABASE_CONNECTION_TIMEOUT_IN_MS';
export const DATABASE_IDLE_TIMEOUT_IN_MS = 'DATABASE_IDLE_TIMEOUT_IN_MS';
export const DATABASE_MAX_CONCURRENT_CONNECTIONS =
  'DATABASE_MAX_CONCURRENT_CONNECTIONS';
export const DATABASE_IDLE_TRANSACTION_SESSION_TIMEOUT_IN_MS =
  'DATABASE_IDLE_TRANSACTION_SESSION_TIMEOUT_IN_MS';

const POSTGRES_PROTOCOL = /^postgres(ql)?$/;

export const databaseSchema = {
  [DATABASE_URL]: z.url({
    protocol: POSTGRES_PROTOCOL,
    error:
      "DATABASE_URL must be a valid URL starting with 'postgres://' or 'postgresql://'.",
  }),
  [DATABASE_CONNECTION_TIMEOUT_IN_MS]: z.coerce
    .number()
    .int()
    .gte(1000, {
      error:
        'The DATABASE_CONNECTION_TIMEOUT_IN_MS variable must be greater or equal than 1000 (1 second)',
    })
    .default(10000),
  [DATABASE_IDLE_TIMEOUT_IN_MS]: z.coerce
    .number()
    .int()
    .gte(1000, {
      error:
        'The DATABASE_IDLE_TIMEOUT_IN_MS variable must be greater or equal than 1000 (1 second)',
    })
    .default(10000),
  [DATABASE_MAX_CONCURRENT_CONNECTIONS]: z.coerce
    .number()
    .int()
    .gte(
      1,
      'The DATABASE_MAX_CONCURRENT_CONNECTIONS variable must be greater or equal than 1',
    )
    .default(1),
  [DATABASE_IDLE_TRANSACTION_SESSION_TIMEOUT_IN_MS]: z.coerce
    .number()
    .int()
    .gte(1000, {
      error:
        'The DATABASE_IDLE_TRANSACTION_SESSION_TIMEOUT variable must be greater or equal than 1000 (1 second)',
    })
    .default(10000),
};

export type DatabaseEnv = z.infer<z.ZodObject<typeof databaseSchema>>;
