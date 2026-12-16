import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { defineConfig } from 'vitest/config';

const exampleEnv = parseEnv(readFileSync('.env.example', 'utf8'));

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.integration-spec.ts'],
    // Descargar la imagen y arrancar Postgres tarda más que un test normal.
    testTimeout: 30_000,
    hookTimeout: 120_000,
    // Cada archivo levanta su propio contenedor: sin compartir estado.
    env: { ...exampleEnv, NODE_ENV: 'test' },
  },
});
