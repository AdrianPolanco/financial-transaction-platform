import { z } from 'zod';

export const appSchema = {
  NODE_ENV: z.enum(['dev', 'prod', 'test'], {
    error: "The only valid fields are 'dev', 'prod' and 'test'",
  }),
  PORT: z.coerce
    .number()
    .gte(1024, { error: 'The PORT variable must be 1024 or greater.' })
    .lte(65535, { error: 'The PORT variable must be 65535 or lesser.' }),
};

export type AppEnv = z.infer<z.ZodObject<typeof appSchema>>;

export const NodeEnv = {
  PROD: 'prod',
  DEV: 'dev',
  TEST: 'test',
} as const;

export const APPLICATION_NAME = 'financial-transaction-platform';
