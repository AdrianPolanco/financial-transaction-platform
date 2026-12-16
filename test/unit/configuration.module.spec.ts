import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import type { Env } from '../../src/configuration/validation/getValidationSchemas.helper.js';

const VALID_NODE_ENV = 'prod';
const VALID_PROVIDER = 'stripe';
const VALID_PORT = '4000';
const VALID_DATABASE_URL =
  'postgresql://ftp:ftp_dev_password@localhost:5432/ftp';

// `ConfigModule.forRoot` valida al evaluarse el archivo del módulo, así que
// cada test fija las variables ANTES de importarlo.
async function compileConfigurationModule() {
  const { ConfigurationModule } =
    await import('../../src/configuration/configuration.module.js');

  return Test.createTestingModule({ imports: [ConfigurationModule] }).compile();
}

describe('ConfigurationModule', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv('NODE_ENV', VALID_NODE_ENV);
    vi.stubEnv('PORT', VALID_PORT);
    vi.stubEnv('PROVIDER', VALID_PROVIDER);
    vi.stubEnv('DATABASE_URL', VALID_DATABASE_URL);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('compile_ValidEnvironment_ExposesValidatedValues', async () => {
    const moduleRef = await compileConfigurationModule();
    const config = moduleRef.get<ConfigService<Env, true>>(ConfigService);

    expect(config.get('NODE_ENV', { infer: true })).toBe(VALID_NODE_ENV);
    expect(config.get('PORT', { infer: true })).toBe(Number(VALID_PORT));

    await moduleRef.close();
  });

  it('compile_InvalidNodeEnv_Rejects', async () => {
    vi.stubEnv('NODE_ENV', 'staging');

    await expect(compileConfigurationModule()).rejects.toThrow(
      "The only valid fields are 'dev', 'prod' and 'test'",
    );
  });

  it('compile_PortOutOfRange_Rejects', async () => {
    vi.stubEnv('PORT', '80');

    await expect(compileConfigurationModule()).rejects.toThrow(
      'The PORT variable must be 1024 or greater.',
    );
  });

  it('compile_FakeProviderInProd_Rejects', async () => {
    vi.stubEnv('PROVIDER', 'fake');

    await expect(compileConfigurationModule()).rejects.toThrow(
      'is not allowed when NODE_ENV is',
    );
  });

  it('compile_FakeProviderInDev_ExposesProvider', async () => {
    vi.stubEnv('NODE_ENV', 'dev');
    vi.stubEnv('PROVIDER', 'fake');

    const moduleRef = await compileConfigurationModule();
    const config = moduleRef.get<ConfigService<Env, true>>(ConfigService);

    expect(config.get('PROVIDER', { infer: true })).toBe('fake');

    await moduleRef.close();
  });
});
