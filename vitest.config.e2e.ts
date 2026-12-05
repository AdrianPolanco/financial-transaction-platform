import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { defineConfig } from 'vitest/config';

const exampleEnv = parseEnv(readFileSync('.env.example', 'utf8'));

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    // CI no tiene `.env`: los valores salen de `.env.example`.
    env: { ...exampleEnv, NODE_ENV: 'test' },
  },
});
