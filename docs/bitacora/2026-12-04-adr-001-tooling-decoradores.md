# 2026-12-04: ¿Funcionan los decoradores de Nest con Vitest?

Experimento de apoyo a [ADR-001](../adr/0001-tooling-base.md). Se hizo en una copia temporal del proyecto: Jest, SWC y `esbuild` no se instalaron en el repositorio.

## Pregunta

¿Qué combinaciones de ejecutor y compilador emiten `design:paramtypes`, y qué pasa cuando falta?

## Entorno

Windows 11, Node 24.22.1.

| Paquete | Versión |
|---|---|
| `@nestjs/core` / `@nestjs/cli` | 12.6.3 / 12.0.15 |
| `typescript` | 6.0.3 |
| `vitest` / `vite` | 4.1.12 / 8.4.1 |
| `jest` / `ts-jest` | 30.5.2 / 29.4.15 |
| `unplugin-swc` / `@swc/core` / `@swc/cli` | 2.0.0 / 1.16.22 / 0.8.2 |
| `esbuild` | 0.28.2 |

## Montaje

Test añadido (`src/deco.spec.ts`), junto al `app.controller.spec.ts` del repo:

```ts
import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';

describe('decorator metadata', () => {
  it('emits design:paramtypes', () => {
    const types = Reflect.getMetadata('design:paramtypes', AppController);
    expect(types).toEqual([AppService]);
  });

  it('injects the real provider', async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [AppController],
      providers: [AppService],
    }).compile();
    expect(moduleRef.get(AppController).getHello()).toBe('Hello World!');
  });
});
```

Vitest con SWC (`vitest.swc.config.ts`):

```ts
import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  oxc: false,
  plugins: [swc.vite({ module: { type: 'es6' } })],
  resolve: { tsconfigPaths: true },
  test: { globals: true, root: './', include: ['**/*.spec.ts'] },
});
```

Jest en ESM (`jest.config.cjs`, ejecutado con `node --experimental-vm-modules node_modules/jest/bin/jest.js`):

```js
module.exports = {
  testEnvironment: 'node',
  roots: ['<rootDir>/src'],
  testRegex: '\\.spec\\.ts$',
  extensionsToTreatAsEsm: ['.ts'],
  moduleNameMapper: { '^(\\.{1,2}/.*)\\.js$': '$1' },
  transform: { '^.+\\.ts$': ['ts-jest', { useESM: true, tsconfig: 'tsconfig.jest.json' }] },
};
```

`tsconfig.jest.json` extiende el del repo y cambia `types` a `["jest", "node"]`.

## 1. Metadata e inyección

| Caso | Resultado |
|---|---|
| Vitest + Oxc (configuración del repo) | 3/3 tests pasan |
| Vitest + SWC | 3/3 tests pasan |
| Jest + `ts-jest` con `--experimental-vm-modules` | 3/3 tests pasan |
| Jest + `ts-jest` sin el flag | Las 2 suites fallan: `Must use import to load ES Module` |
| **Control:** Vitest + Oxc con `emitDecoratorMetadata: false` | 3/3 tests fallan |
| **Control:** transformación directa con `esbuild`, pidiendo la metadata en `tsconfigRaw` | La salida no contiene `design:paramtypes` |

Fallo del control sin metadata:

```text
AssertionError: expected undefined to deeply equal [ [Function AppService] ]

TypeError: Cannot read properties of undefined (reading 'getHello')
 ❯ AppController.getHello src/app.controller.ts:10:28
```

El segundo error es el importante: `compile()` no se queja. El fallo aparece después, al usar la dependencia. El `app.controller.spec.ts` del repo también falla en este control, así que ya sirve de guarda.

## 2. Errores de tipos

Se añadió un test con `const amount: number = 'ten';`.

| Herramienta | ¿Lo detecta? |
|---|---|
| Vitest + Oxc | No, el test pasa |
| Vitest + SWC | No, el test pasa |
| `ts-jest`, `isolatedModules: true` | No, el test pasa |
| `ts-jest`, `isolatedModules: false` | No, el test pasa; avisa `TS151002` (los módulos `nodenext` solo se soportan con `isolatedModules: true`) |
| `tsc --noEmit -p tsconfig.json` | Sí: `TS2322` |

## 3. Velocidad de los tests

7 ejecuciones por caso, tiempo total del proceso. Mediana (mínimo–máximo).

| Caso | 2 archivos | 50 archivos |
|---|---|---|
| Vitest + Oxc | 3,32 s (2,74–4,20) | 27,43 s (17,39–34,83) |
| Vitest + SWC | 2,91 s (2,33–6,06) | 26,76 s (16,17–34,11) |
| Jest + `ts-jest` | 6,80 s (4,57–8,90) | 21,90 s (15,80–27,53) |
| Jest + `ts-jest --no-cache` | 4,96 s (3,69–6,44) | 27,02 s (17,04–57,09) |

- Los 2 archivos son el spec del repo y el del experimento. Los 50 se obtienen añadiendo 48 copias de este último.
- La máquina tenía mucho ruido: con 2 archivos, Jest sin caché salió más rápido que con caché. No conviene sacar conclusiones de diferencias pequeñas.
- Con 50 archivos, Jest con caché tuvo la mejor mediana. Vitest no ganó en velocidad en todos los casos.

## 4. Build

5 ejecuciones por caso. Se borró `tsconfig.build.tsbuildinfo` antes de cada serie.

| Caso | Mediana (mínimo–máximo) | `design:paramtypes` en `dist` |
|---|---|---|
| `nest build` (`tsc`) | 5,71 s (4,96–8,87) | Sí |
| `nest build -b swc` | 0,93 s (0,86–1,26) | Sí |

Solo se comprobó la presencia de la metadata en la salida de SWC; no se arrancó la aplicación compilada con él.

## Qué aprendí

- Los tipos de TypeScript desaparecen al compilar. `emitDecoratorMetadata` hace que el compilador escriba en la salida los tipos de los parámetros del constructor, y de ahí lee Nest qué inyectar.
- Que sea el compilador quien la escribe explica que dependa de la herramienta: `tsc`, SWC y Oxc lo implementan; `esbuild` no.
- "Vitest usa `esbuild`" dejó de ser cierto en este proyecto con Vite 8. Convenía medirlo antes de añadir SWC por precaución.
- Un test en verde no dice nada sobre los tipos: hace falta `tsc --noEmit` aparte.
