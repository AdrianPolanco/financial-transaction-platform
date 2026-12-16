import { getValidationSchemas } from '../../src/configuration/validation/getValidationSchemas.helper.js';
import {
  appSchema,
  databaseSchema,
  providerSchema,
  PROVIDER_OUTCOME,
  FAKE_PROVIDER_CREATION_LATENCY_IN_MS,
  FAKE_PROVIDER_CREATION_OUTCOME,
  FAKE_PROVIDER_CAPTURE_LATENCY_IN_MS,
  FAKE_PROVIDER_CAPTURE_OUTCOME,
  FAKE_PROVIDER_CANCEL_LATENCY_IN_MS,
  FAKE_PROVIDER_CANCEL_OUTCOME,
  FAKE_PROVIDER_RETRIEVE_LATENCY_IN_MS,
} from '../../src/configuration/validation/schemas/index.js';

const DATABASE_URL_VALUE =
  'postgresql://ftp:ftp_dev_password@localhost:5432/ftp';

const validEnv = {
  NODE_ENV: 'dev',
  PORT: '3000',
  PROVIDER: 'fake',
  DATABASE_URL: DATABASE_URL_VALUE,
};

describe('getValidationSchemas', () => {
  it('getValidationSchemas_BarrelExports_IncludesEveryKey', () => {
    const expectedKeys = [appSchema, providerSchema, databaseSchema].flatMap(
      (shape) => Object.keys(shape),
    );

    const keys = Object.keys(getValidationSchemas().shape);

    expect(keys.toSorted()).toEqual(expectedKeys.toSorted());
  });

  it('parse_ValidEnvironment_CoercesPortToNumber', () => {
    const result = getValidationSchemas().parse(validEnv);

    expect(result).toEqual({
      NODE_ENV: 'dev',
      PORT: 3000,
      PROVIDER: 'fake',
      DATABASE_URL: DATABASE_URL_VALUE,
      DATABASE_CONNECTION_TIMEOUT_IN_MS: 10000,
      DATABASE_IDLE_TIMEOUT_IN_MS: 10000,
      DATABASE_MAX_CONCURRENT_CONNECTIONS: 1,
      DATABASE_IDLE_TRANSACTION_SESSION_TIMEOUT_IN_MS: 10000,
      FAKE_PROVIDER_CREATION_LATENCY_IN_MS: 0,
      FAKE_PROVIDER_CREATION_OUTCOME: 'SUCCESS',
      FAKE_PROVIDER_CAPTURE_LATENCY_IN_MS: 0,
      FAKE_PROVIDER_CAPTURE_OUTCOME: 'SUCCESS',
      FAKE_PROVIDER_CANCEL_LATENCY_IN_MS: 0,
      FAKE_PROVIDER_CANCEL_OUTCOME: 'SUCCESS',
      FAKE_PROVIDER_RETRIEVE_LATENCY_IN_MS: 0,
    });
  });

  it.each(['1024', '65535'])('parse_PortAtLimit%s_Succeeds', (port) => {
    const result = getValidationSchemas().safeParse({
      ...validEnv,
      PORT: port,
    });

    expect(result.success).toBe(true);
  });

  it.each(['1023', '65536', 'abc'])('parse_InvalidPort%s_Fails', (port) => {
    const result = getValidationSchemas().safeParse({
      ...validEnv,
      PORT: port,
    });

    expect(result.error?.issues.map((issue) => issue.path)).toEqual([['PORT']]);
  });

  it('parse_UnknownNodeEnv_FailsWithCustomMessage', () => {
    const result = getValidationSchemas().safeParse({
      ...validEnv,
      NODE_ENV: 'staging',
    });

    expect(result.error?.issues[0]?.message).toBe(
      "The only valid fields are 'dev', 'prod' and 'test'",
    );
  });

  it('parse_EmptyEnvironment_ReportsEveryRequiredKey', () => {
    const result = getValidationSchemas().safeParse({});

    expect(result.error?.issues.map((issue) => issue.path[0])).toEqual([
      'NODE_ENV',
      'PORT',
      'PROVIDER',
      'DATABASE_URL',
    ]);
  });

  it.each(['not-a-url', 'mysql://localhost:3306/db'])(
    'parse_InvalidDatabaseUrl%s_FailsOnThatKey',
    (url) => {
      const result = getValidationSchemas().safeParse({
        ...validEnv,
        DATABASE_URL: url,
      });

      expect(result.error?.issues.map((issue) => issue.path)).toEqual([
        ['DATABASE_URL'],
      ]);
    },
  );

  it('parse_FakeProviderInProd_FailsOnProvider', () => {
    const result = getValidationSchemas().safeParse({
      ...validEnv,
      NODE_ENV: 'prod',
    });

    expect(result.error?.issues.map((issue) => issue.path)).toEqual([
      ['PROVIDER'],
    ]);
  });

  it('parse_StripeProviderInProd_Succeeds', () => {
    const result = getValidationSchemas().safeParse({
      ...validEnv,
      NODE_ENV: 'prod',
      PROVIDER: 'stripe',
    });

    expect(result.success).toBe(true);
  });

  it.each([
    FAKE_PROVIDER_CREATION_LATENCY_IN_MS,
    FAKE_PROVIDER_CAPTURE_LATENCY_IN_MS,
    FAKE_PROVIDER_CANCEL_LATENCY_IN_MS,
    FAKE_PROVIDER_RETRIEVE_LATENCY_IN_MS,
  ])('parse_%sOutOfRange_FailsOnThatKey', (key) => {
    const result = getValidationSchemas().safeParse({
      ...validEnv,
      [key]: '60001',
    });

    expect(result.error?.issues.map((issue) => issue.path)).toEqual([[key]]);
  });

  it.each([
    FAKE_PROVIDER_CREATION_OUTCOME,
    FAKE_PROVIDER_CAPTURE_OUTCOME,
    FAKE_PROVIDER_CANCEL_OUTCOME,
  ])('parse_%sUnknownValue_FailsOnThatKey', (key) => {
    const result = getValidationSchemas().safeParse({
      ...validEnv,
      [key]: 'EXPLODED',
    });

    expect(result.error?.issues.map((issue) => issue.path)).toEqual([[key]]);
  });

  it.each(Object.values(PROVIDER_OUTCOME))(
    'parse_Outcome%s_Succeeds',
    (value) => {
      const result = getValidationSchemas().parse({
        ...validEnv,
        [FAKE_PROVIDER_CREATION_OUTCOME]: value,
      });

      expect(result[FAKE_PROVIDER_CREATION_OUTCOME]).toBe(value);
    },
  );

  it('parse_RetrieveOutcome_IsNotPartOfTheSchema', () => {
    const keys = Object.keys(getValidationSchemas().shape);

    expect(keys).not.toContain('FAKE_PROVIDER_RETRIEVE_OUTCOME');
  });
});
