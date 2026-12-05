import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { getValidationSchemas } from '../../src/configuration/validation/getValidationSchemas.helper.js';

const ENV_EXAMPLE_PATH = '.env.example';

describe('.env.example', () => {
  it('parse_EnvExample_SatisfiesValidationSchema', () => {
    const exampleEnv = parseEnv(readFileSync(ENV_EXAMPLE_PATH, 'utf8'));

    const result = getValidationSchemas().safeParse(exampleEnv);

    expect(result.error?.issues ?? []).toEqual([]);
  });
});
