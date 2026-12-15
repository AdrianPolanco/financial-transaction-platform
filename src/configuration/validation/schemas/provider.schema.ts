import { z } from 'zod';
import {
  PAYMENT_PROVIDER,
  PaymentProvider,
} from '../../../shared-kernel/domain/types/payment-provider.type.js';
import { NodeEnv, type AppEnv } from './app.schema.js';

const FAKE_LATENCY_MIN_MS = 0;
const FAKE_LATENCY_MAX_MS = 60_000;

export const PROVIDER_OUTCOME = {
  SUCCESS: 'SUCCESS',
  REJECTED: 'REJECTED',
  UNCERTAIN: 'UNCERTAIN',
  RETRYABLE_ERROR: 'RETRYABLE_ERROR',
} as const;

export type ProviderOutcome =
  (typeof PROVIDER_OUTCOME)[keyof typeof PROVIDER_OUTCOME];

export const PROVIDER = 'PROVIDER';

// Una constante por variable: el adaptador las usa para leer el ConfigService.
export const FAKE_PROVIDER_CREATION_LATENCY_IN_MS =
  'FAKE_PROVIDER_CREATION_LATENCY_IN_MS';
export const FAKE_PROVIDER_CREATION_OUTCOME = 'FAKE_PROVIDER_CREATION_OUTCOME';
export const FAKE_PROVIDER_CAPTURE_LATENCY_IN_MS =
  'FAKE_PROVIDER_CAPTURE_LATENCY_IN_MS';
export const FAKE_PROVIDER_CAPTURE_OUTCOME = 'FAKE_PROVIDER_CAPTURE_OUTCOME';
export const FAKE_PROVIDER_CANCEL_LATENCY_IN_MS =
  'FAKE_PROVIDER_CANCEL_LATENCY_IN_MS';
export const FAKE_PROVIDER_CANCEL_OUTCOME = 'FAKE_PROVIDER_CANCEL_OUTCOME';
export const FAKE_PROVIDER_RETRIEVE_LATENCY_IN_MS =
  'FAKE_PROVIDER_RETRIEVE_LATENCY_IN_MS';

// Las reglas viven una sola vez, aquí. Cada variable solo dice cuál es.
const latencyInMs = () =>
  z.coerce
    .number()
    .int()
    .gte(FAKE_LATENCY_MIN_MS)
    .lte(FAKE_LATENCY_MAX_MS)
    .default(0);

const outcome = () =>
  z
    .enum(PROVIDER_OUTCOME, {
      error: `The only valid options in this field are ${Object.values(PROVIDER_OUTCOME).join(', ')}.`,
    })
    .default(PROVIDER_OUTCOME.SUCCESS);

export const providerSchema = {
  [PROVIDER]: z.enum(['fake', 'stripe'], {
    error: "The only valid options in this field are 'fake' and 'stripe'.",
  }),

  // Escrituras: latencia y outcome simulados.
  [FAKE_PROVIDER_CREATION_LATENCY_IN_MS]: latencyInMs(),
  [FAKE_PROVIDER_CREATION_OUTCOME]: outcome(),
  [FAKE_PROVIDER_CAPTURE_LATENCY_IN_MS]: latencyInMs(),
  [FAKE_PROVIDER_CAPTURE_OUTCOME]: outcome(),
  [FAKE_PROVIDER_CANCEL_LATENCY_IN_MS]: latencyInMs(),
  [FAKE_PROVIDER_CANCEL_OUTCOME]: outcome(),

  // Lectura: solo latencia, retrieve no cambia nada en el proveedor.
  [FAKE_PROVIDER_RETRIEVE_LATENCY_IN_MS]: latencyInMs(),
};

export type ProviderEnv = z.infer<z.ZodObject<typeof providerSchema>>;

/** Simulación de una operación que escribe en el proveedor. */
export type FakeWriteOperationConfig = {
  latencyInMs: number;
  outcome: ProviderOutcome;
};

/** Simulación de una lectura: solo latencia, no cambia nada en el proveedor. */
export type FakeReadOperationConfig = Pick<
  FakeWriteOperationConfig,
  'latencyInMs'
>;

/** Toda la configuración del gateway fake, agrupada por operación. */
export type FakeGatewayConfig = {
  provider: PaymentProvider;
  creation: FakeWriteOperationConfig;
  capture: FakeWriteOperationConfig;
  cancel: FakeWriteOperationConfig;
  retrieve: FakeReadOperationConfig;
};

/**
 * Arma la configuración del fake a partir del entorno ya validado. Devuelve
 * `undefined` en producción o si el proveedor no es el fake, así quien la
 * pida no puede usarla fuera de dev/test.
 */
export function getFakeGatewayConfig(
  env: AppEnv & ProviderEnv,
): FakeGatewayConfig | undefined {
  const isFakeAllowed =
    env.NODE_ENV !== NodeEnv.PROD && env.PROVIDER === PAYMENT_PROVIDER.FAKE;

  if (!isFakeAllowed) {
    return undefined;
  }

  return {
    provider: env[PROVIDER],
    creation: {
      latencyInMs: env[FAKE_PROVIDER_CREATION_LATENCY_IN_MS],
      outcome: env[FAKE_PROVIDER_CREATION_OUTCOME],
    },
    capture: {
      latencyInMs: env[FAKE_PROVIDER_CAPTURE_LATENCY_IN_MS],
      outcome: env[FAKE_PROVIDER_CAPTURE_OUTCOME],
    },
    cancel: {
      latencyInMs: env[FAKE_PROVIDER_CANCEL_LATENCY_IN_MS],
      outcome: env[FAKE_PROVIDER_CANCEL_OUTCOME],
    },
    retrieve: { latencyInMs: env[FAKE_PROVIDER_RETRIEVE_LATENCY_IN_MS] },
  };
}
