import { z } from 'zod';
import * as schemas from './schemas/index.js';

type Schemas = typeof schemas;

// Convierte  A | B | C  en  A & B & C
type UnionToIntersection<U> = (
  U extends unknown ? (u: U) => void : never
) extends (i: infer I) => void
  ? I
  : never;

type EnvShape =
  UnionToIntersection<Schemas[keyof Schemas]> extends infer S extends
    z.ZodRawShape
    ? S
    : never;

export type Env = z.infer<z.ZodObject<EnvShape>>;

export function getValidationSchemas() {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  const shape = Object.assign({}, ...Object.values(schemas)) as EnvShape;
  return z.object(shape);
}
