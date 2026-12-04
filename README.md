# Financial Transaction Platform

Plataforma backend de aprendizaje que simula capacidades de una plataforma financiera: pagos con Stripe en modo test y transferencias internas, con foco en consistencia, concurrencia y recuperación ante fallos. No maneja dinero real.

**Estado:** fase 0 (base del proyecto). Por ahora la aplicación solo expone el endpoint de ejemplo `GET /`.

**Stack previsto:** Node.js, TypeScript, NestJS, PostgreSQL (`pg`, SQL directo), RabbitMQ y Stripe. Hoy solo están en uso Node.js, TypeScript y NestJS.

Diseño completo, fases y decisiones: **[documento de arquitectura](docs/architecture/arquitectura.md)**.

## Requisitos

- Git
- Node.js 24 (el CI usa la 24.22.1) y npm
- Solo para hacer commits: [Docker](https://www.docker.com/) en ejecución, o [gitleaks](https://github.com/gitleaks/gitleaks) instalado

No hacen falta base de datos, cuentas externas ni claves.

## Arrancar

```bash
git clone https://github.com/AdrianPolanco/financial-transaction-platform.git
cd financial-transaction-platform
npm ci
npm run start:dev
```

En otra terminal:

```bash
curl http://localhost:3000/
# Hello World!
```

En Windows PowerShell usa `curl.exe`.

### Configuración

| Variable | Por defecto | Para qué |
|---|---|---|
| `PORT` | `3000` | Puerto HTTP |

La aplicación lee variables de entorno y **todavía no carga `.env` por sí sola**. Para cambiar el puerto:

```bash
PORT=4000 npm run start:dev                 # bash
$env:PORT=4000; npm run start:dev           # PowerShell
```

Para usar un archivo, copia `.env.example` a `.env` (está ignorado por git) y arranca la versión compilada:

```bash
npm run build
node --env-file=.env dist/main.js
```

## Scripts

| Comando | Qué hace |
|---|---|
| `npm run start:dev` | Arranca y recarga al guardar |
| `npm run start:debug` | Igual, con el depurador activo |
| `npm start` | Arranca sin recarga |
| `npm run build` | Compila a `dist/` |
| `npm run start:prod` | Ejecuta lo compilado (requiere `build`) |
| `npm test` | Tests unitarios (`*.spec.ts`) |
| `npm run test:e2e` | Tests de extremo a extremo (`*.e2e-spec.ts`) |
| `npm run test:watch` | Tests en modo observación |
| `npm run test:cov` | Tests con cobertura |
| `npm run lint` | Oxlint con análisis de tipos; los warnings fallan |
| `npm run format` / `npm run format:check` | Aplica / comprueba Prettier |
| `npm run typecheck` | Verifica tipos (los tests no lo hacen) |
| `npm run secrets:staged` | Busca secretos en lo preparado para commit |
| `npm run secrets:history` | Busca secretos en el historial del commit actual |

## Antes de abrir un PR

```bash
npm run lint
npm run format:check
npm run typecheck
npm test
npm run test:e2e
npm run build
```

`npm ci` instala un hook pre-commit que bloquea commits con secretos. El mismo escaneo corre en CI. Si el hook dice que no puede escanear, arranca Docker.

## Documentación

| Dónde | Qué hay |
|---|---|
| [`docs/architecture/arquitectura.md`](docs/architecture/arquitectura.md) | Arquitectura y plan por fases |
| [`docs/adr/`](docs/adr/) | Decisiones de arquitectura |
| [`docs/bitacora/`](docs/bitacora/) | Bitácora de aprendizaje; parte de la [plantilla](docs/bitacora/plantilla.md) |
| [`db/migrations/`](db/migrations/) | Migraciones SQL (a partir de la fase 2) |
| [`AGENTS.md`](AGENTS.md) y [`CLAUDE.md`](CLAUDE.md) | Instrucciones para asistentes de IA |

## Licencia

Ver [LICENSE](LICENSE).
