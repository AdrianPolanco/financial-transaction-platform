import { getValidationSchemas } from '../../src/configuration/validation/getValidationSchemas.helper.js';
import {
  appSchema,
  providerSchema,
} from '../../src/configuration/validation/schemas/index.js';

const validEnv = { NODE_ENV: 'dev', PORT: '3000', PROVIDER: 'fake' };

describe('getValidationSchemas', () => {
  it('getValidationSchemas_BarrelExports_IncludesEveryKey', () => {
    const expectedKeys = [appSchema, providerSchema].flatMap((shape) =>
      Object.keys(shape),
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
      FAKE_GATEWAY_LATENCY_MS: 0,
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
    ]);
  });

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
});
