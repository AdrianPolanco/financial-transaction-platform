# ADR-001: Tooling base (sistema de módulos, ejecutor de tests y compilador)

- **Estado:** Aceptado
- **Fecha:** 2026-12-04
- **Fase:** 0 (F0.3)
- **Evidencia:** [bitácora del experimento](../bitacora/2026-12-04-adr-001-tooling-decoradores.md)

## Contexto

NestJS resuelve la inyección por constructor leyendo la metadata `design:paramtypes`. Esa metadata no existe en JavaScript: la genera el compilador cuando hay decoradores y `experimentalDecorators` más `emitDecoratorMetadata` están activos. Cada herramienta que transforma TypeScript (build y tests) debe emitirla por su cuenta. Si no lo hace, Nest instancia la clase sin errores al arrancar el módulo de test y la dependencia queda en `undefined`.

El [documento de arquitectura](../architecture/arquitectura.md) (entonces `README.md`; §13 y §16) partía de dos supuestos que ya no se cumplen en este repositorio:

| Supuesto del README | Estado real |
|---|---|
| El scaffold trae Jest con `ts-jest` | El scaffold de NestJS 12 que usa este repo trae Vitest, y los paquetes de Nest son solo ESM |
| Vitest se basa en `esbuild`, que no emite la metadata | Vitest 4.1 corre sobre Vite 8, que transforma con Oxc; Oxc sí la emite leyendo el `tsconfig.json` |

La advertencia sobre `esbuild` sigue siendo correcta; lo que cambió es que Vitest ya no lo usa aquí para transformar.

## Opciones consideradas

### Ejecutor de tests

| Criterio | Vitest + Oxc (actual) | Vitest + SWC | Jest + `ts-jest` |
|---|---|---|---|
| Emite la metadata y la DI funciona | Sí | Sí | Sí |
| Configuración extra | Ninguna | `unplugin-swc`, `@swc/core`, `oxc: false` | `jest`, `ts-jest`, configuración ESM, mapeo de imports `.js` y flag `--experimental-vm-modules` |
| Detecta errores de tipos | No | No | No, en esta configuración |
| Mediana con 2 archivos de test | 3,32 s | 2,91 s | 6,80 s |
| Mediana con 50 archivos sintéticos | 27,43 s | 26,76 s | 21,90 s (27,02 s sin caché) |

Las mediciones tienen mucha dispersión (rangos que se solapan, por ejemplo 17–35 s) y los 50 archivos son copias de un mismo test. Sirven para descartar diferencias de orden de magnitud, no para ordenar los ejecutores por velocidad.

### Compilador del build

| Criterio | `tsc` (`nest build`, actual) | SWC (`nest build -b swc`) |
|---|---|---|
| Emite la metadata | Sí | Sí |
| Verifica tipos al compilar | Sí | No, salvo que se pida aparte (`--type-check`) |
| Mediana del build | 5,71 s | 0,93 s |
| Dependencias extra | Ninguna | `@swc/cli`, `@swc/core` |

### Sistema de módulos

ESM es lo que trae el scaffold y lo que publican los paquetes de Nest 12. CommonJS iría contra ambos, así que no se midió como alternativa.

## Decisión

1. **Sistema de módulos:** ESM (`"type": "module"`, `module` y `moduleResolution` en `nodenext`, imports relativos terminados en `.js`).
2. **Ejecutor de tests:** Vitest 4 con el transformador por defecto de Vite 8 (Oxc). Sin SWC y sin migrar a Jest.
3. **Compilador:** `tsc`, a través de `nest build`.
4. **Metadata de decoradores:** `experimentalDecorators` y `emitDecoratorMetadata` permanecen en `true` en `tsconfig.json`.

Es lo que el repositorio ya ejecuta; este ADR no cambia código ni dependencias.

Razones:

- Vitest con Oxc hace funcionar la DI sin ninguna dependencia ni configuración adicional.
- SWC no resolvió ningún problema medido en los tests y añade dos o tres dependencias.
- Jest exige más configuración en ESM y un flag experimental, sin ventaja demostrada en detección de errores.
- El build con `tsc` es más lento, pero 6 s no es un problema hoy y verifica los tipos en el mismo paso.

## Consecuencias

- **Los tests no verifican tipos.** `npm test` puede pasar con errores de tipos. La verificación es un paso obligatorio aparte: `npx tsc --noEmit -p tsconfig.json`, también en el CI. El build no la sustituye, porque `tsconfig.build.json` excluye los tests.
- Las mocks se escriben con `vi.fn()`, no con `jest.fn()`.
- Debe existir siempre al menos un test que resuelva un provider real por constructor mediante `Test.createTestingModule`. Hoy es `src/app.controller.spec.ts`; el control del experimento muestra que falla si se pierde la metadata. Si se borra el código de ejemplo, otro test debe cumplir ese papel.

## Riesgos

| Riesgo | Señal | Mitigación |
|---|---|---|
| Alguien desactiva `emitDecoratorMetadata` | `TypeError: Cannot read properties of undefined` en tests con DI | El test de DI anterior |
| Una actualización de Vite o Vitest cambia el transformador o su soporte de metadata | Fallan los tests con DI tras actualizar | Actualizar en un PR propio con los tests completos |
| Se introduce una herramienta basada en `esbuild` (por ejemplo `tsx`) para ejecutar código con DI | Dependencias en `undefined` solo en esa ruta | Ejecutar procesos desde la salida de `nest build` |
| Se inyecta por constructor algo tipado con una interfaz | Nest no puede resolver la dependencia | Usar un token explícito con `@Inject()`; las interfaces no existen en runtime |
| Importaciones circulares entre clases decoradas en ESM | Error de inicialización al importar | No se probó en este experimento; evitar ciclos entre módulos |

## Cuándo revisar esta decisión

- El build o los tests se vuelven una molestia en el ciclo diario o en el CI. El primer candidato es SWC para el build, manteniendo `tsc --noEmit` en el CI.
- Vite o NestJS cambian el soporte de decoradores (por ejemplo, el paso a decoradores estándar).
