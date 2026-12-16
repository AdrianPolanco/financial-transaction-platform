import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { defineConfig } from 'vitest/config';

// DATABASE_URL la pone global-setup.ts con el contenedor; la del ejemplo no aplica.
const { DATABASE_URL: _databaseUrl, ...exampleEnv } = parseEnv(
  readFileSync('.env.example', 'utf8'),
);

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    globalSetup: ['./test/e2e/global-setup.ts'],
    hookTimeout: 120_000,
    include: ['**/*.e2e-spec.ts'],
    // CI no tiene `.env`: los valores salen de `.env.example`.
    env: { ...exampleEnv, NODE_ENV: 'test' },
  },
});
