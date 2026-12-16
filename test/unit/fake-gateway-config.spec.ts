import { getValidationSchemas } from '../../src/configuration/validation/getValidationSchemas.helper.js';
import {
  getFakeGatewayConfig,
  PROVIDER_OUTCOME,
} from '../../src/configuration/validation/schemas/index.js';

const BASE_ENV = {
  NODE_ENV: 'dev',
  PORT: '3000',
  PROVIDER: 'fake',
  DATABASE_URL: 'postgresql://ftp:ftp_dev_password@localhost:5432/ftp',
};

function envWith(overrides: Record<string, string> = {}) {
  return getValidationSchemas().parse({ ...BASE_ENV, ...overrides });
}

describe('getFakeGatewayConfig', () => {
  it.each(['dev', 'test'])(
    'getFakeGatewayConfig_FakeProviderIn%s_ReturnsConfigGroupedByOperation',
    (nodeEnv) => {
      const env = envWith({
        NODE_ENV: nodeEnv,
        FAKE_PROVIDER_CREATION_LATENCY_IN_MS: '100',
        FAKE_PROVIDER_CREATION_OUTCOME: PROVIDER_OUTCOME.REJECTED,
        FAKE_PROVIDER_CAPTURE_LATENCY_IN_MS: '200',
        FAKE_PROVIDER_CAPTURE_OUTCOME: PROVIDER_OUTCOME.UNCERTAIN,
        FAKE_PROVIDER_CANCEL_LATENCY_IN_MS: '300',
        FAKE_PROVIDER_CANCEL_OUTCOME: PROVIDER_OUTCOME.RETRYABLE_ERROR,
        FAKE_PROVIDER_RETRIEVE_LATENCY_IN_MS: '400',
      });

      expect(getFakeGatewayConfig(env)).toEqual({
        provider: 'fake',
        creation: { latencyInMs: 100, outcome: 'REJECTED' },
        capture: { latencyInMs: 200, outcome: 'UNCERTAIN' },
        cancel: { latencyInMs: 300, outcome: 'RETRYABLE_ERROR' },
        retrieve: { latencyInMs: 400 },
      });
    },
  );

  it('getFakeGatewayConfig_DefaultValues_UsesZeroLatencyAndSuccess', () => {
    expect(getFakeGatewayConfig(envWith())).toEqual({
      provider: 'fake',
      creation: { latencyInMs: 0, outcome: 'SUCCESS' },
      capture: { latencyInMs: 0, outcome: 'SUCCESS' },
      cancel: { latencyInMs: 0, outcome: 'SUCCESS' },
      retrieve: { latencyInMs: 0 },
    });
  });

  it('getFakeGatewayConfig_Retrieve_HasNoOutcome', () => {
    const config = getFakeGatewayConfig(envWith());

    expect(config?.retrieve).not.toHaveProperty('outcome');
  });

  it.each([
    ['prod', 'stripe'],
    ['dev', 'stripe'],
    ['test', 'stripe'],
  ])(
    'getFakeGatewayConfig_%sWithProvider%s_ReturnsUndefined',
    (nodeEnv, provider) => {
      const env = envWith({ NODE_ENV: nodeEnv, PROVIDER: provider });

      expect(getFakeGatewayConfig(env)).toBeUndefined();
    },
  );

  it('getFakeGatewayConfig_FakeProviderInProd_ReturnsUndefined', () => {
    // El esquema ya rechaza prod + fake; aquí se comprueba la defensa propia.
    const env = { ...envWith(), NODE_ENV: 'prod' as const };

    expect(getFakeGatewayConfig(env)).toBeUndefined();
  });
});
