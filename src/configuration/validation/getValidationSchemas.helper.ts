import { z } from 'zod';
import {
  appSchema,
  databaseSchema,
  providerSchema,
  NodeEnv,
} from './schemas/index.js';
import { PAYMENT_PROVIDER } from '../../shared-kernel/domain/types/payment-provider.type.js';

// Lista explícita: el barrel también exporta constantes que no son esquemas.
const schemas = [appSchema, providerSchema, databaseSchema] as const;

// Convierte  A | B | C  en  A & B & C
type UnionToIntersection<U> = (
  U extends unknown ? (u: U) => void : never
) extends (i: infer I) => void
  ? I
  : never;

type EnvShape =
  UnionToIntersection<(typeof schemas)[number]> extends infer S extends
    z.ZodRawShape
    ? S
    : never;

export type Env = z.infer<z.ZodObject<EnvShape>>;

export function getValidationSchemas() {
  const shape: EnvShape = Object.assign({}, ...schemas);
  return z
    .object(shape)
    .refine(
      (env) =>
        !(
          env.NODE_ENV === NodeEnv.PROD &&
          env.PROVIDER === PAYMENT_PROVIDER.FAKE
        ),
      {
        path: ['PROVIDER'],
        error: "PROVIDER 'fake' is not allowed when NODE_ENV is 'prod'.",
      },
    );
}
