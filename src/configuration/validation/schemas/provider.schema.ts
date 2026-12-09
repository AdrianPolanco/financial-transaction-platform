import { z } from 'zod';

export const providerSchema = {
  PROVIDER: z.enum(['fake', 'stripe'], {
    error: "The only valid options in this field are 'fake' and 'stripe'.",
  }),
  FAKE_GATEWAY_LATENCY_MS: z.coerce.number().int().gte(0).lte(60000).default(0),
};

export type ProviderEnv = z.infer<z.ZodObject<typeof providerSchema>>;

export const FAKE_GATEWAY_LATENCY_MS = 'FAKE_GATEWAY_LATENCY_MS';
export const PROVIDER = 'PROVIDER';
