# Financial Transaction Platform

## Documento de arquitectura y plan de evolución (versión 3)

**Fecha:** 2026-12-04
**Stack principal:** Node.js (LTS vigente), TypeScript, NestJS, PostgreSQL (`pg`, SQL directo), RabbitMQ y Stripe (modo test)
**Enfoque:** backend financiero: pagos, transferencias internas, consistencia, concurrencia y sistemas distribuidos.
**Repositorio:** público. Nunca contiene secretos, datos reales ni información de un empleador.

---

## 0. Qué cambió respecto a la versión anterior

| # | Observación | Cómo quedó |
|---|---|---|
| 1 | No habrá un proyecto Node.js "crudo" previo | Se elimina. El proyecto **nace en NestJS** (fase 0). Las fases 0–2 del documento anterior se fusionan en las fases 0 y 1 de este. |
| 2 | Los fundamentos que faltan se aprenden dentro del proyecto | Nueva sección 3: cada fundamento (event loop, streams, ciclo de vida de procesos…) se aprende en la fase que lo necesita, con un experimento concreto. |
| 3 | Inbox y Outbox no estaban claros | Nueva sección 9: qué es cada uno, qué problema resuelve, qué tablas existen, quién escribe y quién lee, y el recorrido completo de un webhook. |
| 4 | Estructura de carpetas: qué va y qué no va | Sección 10 reescrita: árbol con propósito de cada carpeta, qué NO va en ella, reglas de dependencia y en qué fase aparece cada carpeta. |
| 5 | Cada componente y su función | Nueva sección 8: procesos, dependencias externas, módulos y tablas, cada uno con su función y la fase en que aparece. |

**Equivalencia de fases con el documento anterior:** las fases 0, 1 y 2 anteriores pasan a ser las fases 0 y 1 actuales; las anteriores 3 a 11 pasan a ser las actuales 2 a 10.

### Cambios de la versión 3

| # | Qué se agregó o corrigió | Dónde |
|---|---|---|
| 6 | Cómo se relacionan monolito modular, Ports & Adapters, Layered y microservicios: son ejes distintos, no alternativas entre sí | 4.7 |
| 7 | Qué es un *application context* de NestJS y qué implica; el job de reconciliación como proceso de ejecución única | 7.1 y 7.2 |
| 8 | La regla "entre módulos" con ejemplo (API de intención frente a repositorio), cómo se hace cumplir y las dos formas de pasar el *client* de la transacción | 10.4 |
| 9 | Ejemplos de `Money`, del problema de `BIGINT` como texto y del *deadlock* entre transferencias | 11.1 y 11.9 |
| 10 | Corrección del ADR de tooling: el scaffold de Nest ya trae Jest y `npm run test`; la decisión es mantenerlo o cambiarlo, y qué se rompe al cambiarlo | 13 (fase 0) y 16 |
| 11 | "Se aprende" detallado en cada fase | 13 |
| 12 | Cómo funciona la idempotencia: de dónde salen las claves, el mecanismo paso a paso, los casos y los errores comunes | 11.4 |
| 13 | Estructura columna por columna de cada tabla, con restricciones e índices | 8.4 |

---

## 1. Propósito del proyecto

Construir una plataforma backend de aprendizaje que simule capacidades relevantes de una plataforma financiera moderna, como laboratorio práctico y pieza de portfolio de Backend Engineering.

Tiene dos dominios de negocio:

1. **Procesamiento de pagos externos:** crear, confirmar, capturar, cancelar y reembolsar pagos con Stripe en modo test.
2. **Transferencias internas:** cuentas y transferencias entre cuentas dentro de la plataforma.

Comparten, cuando hay justificación real: `Money`, ledger, idempotencia, auditoría, persistencia, publicación de eventos, observabilidad y recuperación.

El objetivo **no** es una colección de endpoints ni microservicios por moda. Es entender y demostrar cómo se diseñan sistemas que preservan invariantes financieras, toleran fallos, procesan operaciones concurrentes y se recuperan de resultados inciertos.

## 2. Objetivos de aprendizaje

Al finalizar, el desarrollador puede explicar e implementar:

- Fundamentos de Node.js: event loop, libuv, asincronía, streams, buffers, procesos y su ciclo de vida.
- TypeScript estricto y validación de datos en runtime.
- NestJS: inyección de dependencias, módulos y separación de responsabilidades.
- Diseño de dominio: máquinas de estados, invariantes y límites transaccionales.
- PostgreSQL con SQL directo: constraints, índices, transacciones, aislamiento, locks, MVCC y planes de ejecución.
- Idempotencia en APIs y consumidores de mensajes.
- Concurrencia optimista y pesimista, eligiendo cada una según el problema.
- Integración con proveedores externos: timeouts y resultados inciertos.
- Webhooks firmados, duplicados y fuera de orden.
- Transactional Outbox, Inbox, RabbitMQ, publisher confirms, ACK manual, retries y DLQ.
- Ledger de doble entrada y asientos compensatorios.
- Reconciliación entre el estado local y el proveedor.
- Testing unitario, de integración, de concurrencia y de resiliencia.
- Observabilidad: logs estructurados, métricas y trazas.
- Docker, CI/CD, despliegue y operación básica.

## 3. Cómo se aprende: fundamentos sobre la marcha

No hay una fase de "fundamentos" aparte. Todo se aprende dentro del proyecto, cuando el código lo necesita. La teoría nunca va sin código.

### 3.1 Ciclo por pieza

1. Definir en una frase el comportamiento que se quiere.
2. Programar la versión mínima que corra.
3. Romperla con una prueba o un experimento.
4. Estudiar **solo lo necesario** para explicar lo observado: máximo 30 minutos antes de volver al código.
5. Corregir y dejar una prueba que lo demuestre.
6. Anotar en la bitácora (`docs/bitacora/`, a partir de `plantilla.md`) 3 líneas: qué falló, por qué y cómo se resolvió.

### 3.2 Dónde se aprende cada fundamento

| Fundamento | Fase | Cómo aparece en el código |
|---|---|---|
| Arranque de Node, módulos, `package.json`, lockfile, scripts, sistema de módulos (CJS/ESM) | 0 | Scaffold de NestJS y ADR de tooling |
| Ciclo de vida de un request en NestJS (middleware, guard, interceptor, pipe, controller, filtro de excepciones) y DI | 0 | Seguir un request con breakpoints |
| TypeScript estricto: `unknown` frente a `any`, uniones discriminadas, y que las interfaces no existen en runtime | 1 | `Money`, estados, DTOs validados |
| Event loop, `async`/`await`, promesas y condiciones de carrera entre `await` | 1 | Experimento: dos requests simultáneos con una idempotencia ingenua en memoria |
| CPU bloqueando el event loop; libuv y thread pool (explicación breve) | 1 | Experimento: bucle pesado mientras se llama a `/health` |
| Pool de conexiones, transacciones, rollback, `finally` | 2 | `TransactionManager` y experimento de client sin liberar |
| Aislamiento, locks y MVCC | 3 | Anomalías reproducidas con dos sesiones |
| Buffers y streams | 5 | Body crudo del webhook y firma HMAC |
| Señales, errores no manejados y apagado ordenado | 6 y 9 | Relay y worker con `SIGTERM` |
| Backpressure, prefetch, I/O frente a CPU, `worker_threads` (opcional) | 6 | Experimento: 100 mensajes con 200 ms de I/O y luego de CPU |
| Planificación, `Promise.allSettled`, rate limits, iteradores asíncronos | 8 | Job de reconciliación |
| Profiling, heap snapshots, retraso del event loop | 9 | Pruebas de carga y fuga de memoria provocada |
| Estilos arquitectónicos: monolito modular, Ports & Adapters y fronteras entre módulos | 1 | Reglas de importación y ADR de modular monolith |
| Propagar la transacción: parámetro explícito o `AsyncLocalStorage` | 2 | Decisión de diseño de `TransactionManager`, documentada |
| *Application context*, procesos de larga vida y de ejecución única | 6 y 8 | Relay, worker y job de reconciliación |
| *Deadlocks* y orden de bloqueo | 10 | Transferencias cruzadas A→B y B→A |

### 3.3 Uso de IA

La primera versión de todo lo que trate de **concurrencia, transacciones, reintentos, idempotencia y ledger** la escribe el autor. Se delega la configuración y el código repetitivo, y se revisa. La IA también sirve para revisar código y responder preguntas sobre él. Una solución completa de IA a una pieza central se pide solo después de haber intentado la propia, y se analiza cómo podría fallar.

### 3.4 Práctica para entrevistas

Desde la fase 1, 30 minutos por semana: resolver un ejercicio sin IA y explicar en voz alta una decisión del código.

## 4. Principios de arquitectura

### 4.1 Modular monolith primero

Un solo código con módulos de límites explícitos. API, relay, workers y reconciliación son **procesos distintos del mismo código**, con la misma base de datos al inicio. No hay microservicios hasta que exista una razón concreta: escalado independiente, aislamiento operativo, límites de dominio claros o necesidades organizativas.

### 4.2 Dominio independiente de infraestructura

El dominio no importa NestJS, `pg`, Stripe ni RabbitMQ. Sus reglas se prueban sin infraestructura. Los adaptadores implementan interfaces (puertos) definidas hacia el interior.

### 4.3 SQL explícito

`pg` con SQL parametrizado, sin ORM, para ver transacciones, locks y constraints. Siempre se parametrizan los valores; nunca se concatena entrada del usuario.

### 4.4 Transacciones cortas y sin llamadas externas

Nunca se llama a Stripe ni se publica en RabbitMQ dentro de una transacción SQL. La coordinación con el exterior se hace con idempotencia, estados explícitos, Outbox/Inbox y reconciliación.

### 4.5 Entrega at-least-once e idempotencia

No se asume exactly-once de extremo a extremo. Un mensaje puede llegar más de una vez, y eso no debe producir efectos financieros duplicados.

### 4.6 Seguridad por defecto

- Sin datos de tarjeta en el backend: se usa Stripe Payment Element.
- Sin secretos, tokens ni datos sensibles en logs.
- Variables de entorno validadas al arrancar (fallar rápido).
- Autenticación y autorización en rutas protegidas; **ownership**: un cliente solo ve y opera lo suyo.
- Solo claves de Stripe en modo test.

### 4.7 Cómo se relacionan los estilos arquitectónicos

No compiten entre sí: responden preguntas distintas.

| Pregunta | Opciones | Qué usa este proyecto |
|---|---|---|
| ¿Cómo se corta el sistema y cuántas piezas se despliegan? (eje de **módulos**) | Monolito sin estructura · **monolito modular** · microservicios | Monolito modular |
| ¿Hacia dónde apuntan las dependencias dentro de cada módulo? (eje de **capas**) | **Layered** clásica · **Ports & Adapters** (Hexagonal) o **Clean** | Ports & Adapters con las capas `domain`, `application`, `infrastructure` y `presentation` |

```text
                  payments     ledger      audit
                ┌───────────┬───────────┬───────────┐
  presentation  │           │           │           │
  application   │           │           │           │   ← filas: capas
  domain        │           │           │           │     (Ports & Adapters)
  infrastructure│           │           │           │
                └───────────┴───────────┴───────────┘
                  ↑ columnas: módulos (monolito modular)
```

- **Layered clásica:** presentación → negocio → datos. Cada capa depende de la de abajo, así que el negocio depende del acceso a datos y, para probarlo, hace falta la base de datos.
- **Ports & Adapters (Hexagonal) y Clean:** se invierte la dependencia. El dominio no depende de nada: define puertos (interfaces) y la infraestructura los implementa. Clean y Hexagonal son casi la misma idea con vocabulario distinto (Clean añade anillos de entidades y casos de uso).
- **Monolito modular:** un solo desplegable con fronteras internas estrictas entre módulos. Es lo mismo que microservicios sin la red: si un módulo se separa algún día, una llamada a función pasa a ser una llamada HTTP o un mensaje, y quien lo usa no cambia.

Las reglas "entre módulos" de la sección 10.4 pertenecen al eje de columnas. Las reglas de dependencia por capa y el `TransactionManager` pertenecen al eje de filas.

## 5. Alcance funcional

### 5.1 Pagos externos (Stripe en modo test)

Crear, confirmar, autorizar y capturar según el flujo elegido, cancelar mientras sea posible, consultar estado, reembolsos totales y parciales, recibir webhooks y reconciliar con Stripe. Monedas iniciales: `DOP` y `USD`, sujetas a lo que Stripe y el método de pago de prueba permitan realmente.

**Fuera de alcance:** dinero real, marketplace, conversión de divisas, disputas o chargebacks, liquidación (`SETTLED`) y payouts, y cualquier sistema bancario regulado.

### 5.2 Transferencias internas

Cuentas asociadas a clientes, consulta de cuentas y movimientos autorizados, transferencias entre cuentas de la misma moneda, rechazo de saldos negativos, protección contra débitos duplicados y contra transferencias concurrentes que excedan el saldo, y registro de cada movimiento en el ledger. Una transferencia entre monedas distintas se rechaza.

### 5.3 Separación de dominios

Un pago externo y una transferencia interna son entidades distintas, con modelos, reglas y máquinas de estados propios. Solo comparten `Money`, ledger, auditoría e infraestructura.

## 6. Arquitectura lógica

```text
                    Clientes / Payment Element (Stripe)
                                   |
                                   v
                         +-------------------+
                         |    API NestJS     |
                         | Controllers/DTOs  |
                         +---------+---------+
                                   |
                  +----------------+----------------+
                  |                                 |
                  v                                 v
        +--------------------+           +----------------------+
        | Payments / Refunds |           | Accounts / Transfers |
        +---------+----------+           +-----------+----------+
                  |                                  |
                  +----------------+-----------------+
                                   v
                         +-------------------+
                         |  Núcleo financiero|
                         | Money · Ledger    |
                         | Idempotencia      |
                         | Auditoría         |
                         +---------+---------+
                                   v
                         +-------------------+
                         |    PostgreSQL     |
                         | negocio + inbox + |
                         | outbox + ledger   |
                         +----+---------+----+
                              |         ^
                    lee outbox|         | escribe efectos
                              v         |
                          Outbox Relay  |
                              |         |
                              v         |
                          RabbitMQ      |
                              |         |
                              v         |
                           Workers -----+
                              |
                              v
                        Stripe (llamadas salientes, fuera de transacción)

   Stripe --webhook--> API --> Inbox + Outbox (una transacción)
   Reconciliation Job --> Stripe API + PostgreSQL
   Todos los procesos --> OpenTelemetry
```

El diagrama es lógico. No obliga a desplegar cada módulo como servicio.

## 7. Procesos ejecutables

Son entrypoints distintos del mismo código (carpeta `src/processes/`). La API es una aplicación HTTP; el resto se arrancan como *application context* de NestJS, sin servidor HTTP (sección 7.1).

| Proceso | Responsabilidad | Fase |
|---|---|---|
| **API** | Endpoints HTTP, autenticación, recepción de webhooks, health | 0 (health), 1 (pagos) |
| **Outbox Relay** | Lee eventos pendientes de `outbox_events` y los publica en RabbitMQ | 6 |
| **Worker** | Consume colas de RabbitMQ y ejecuta el trabajo asíncrono (ver abajo) | 6 |
| **Reconciliation Job** | Compara el estado local con Stripe y registra o corrige discrepancias. Es de ejecución única (sección 7.2) | 8 |

**Decisión sobre workers:** se empieza con **un único proceso worker con dos consumidores**, uno por cola. Se separa en dos procesos solo si aparece una razón medida (cargas distintas, escalado independiente).

| Consumidor | Cola | Qué hace |
|---|---|---|
| **Payment commands** | `payments.commands` | Ejecuta **comandos salientes**: crear la intención en Stripe, capturar, cancelar, reembolsar. Es el único lugar que llama a Stripe en el camino asíncrono. |
| **Events** | `payments.events` | Procesa **eventos entrantes o internos**: aplica transiciones de estado y asientos del ledger a partir de webhooks y resultados. |

### 7.1 Aplicación HTTP frente a *application context*

```ts
// API: contenedor de dependencias + servidor HTTP
const app = await NestFactory.create(AppModule);
await app.listen(3000);

// Proceso sin HTTP: solo el contenedor de dependencias
const app = await NestFactory.createApplicationContext(OutboxRelayModule);
app.enableShutdownHooks();                       // SIGTERM → cierre ordenado
await app.get(OutboxRelayService).start();       // bucle de polling
```

`NestFactory.create` construye el contenedor de inyección de dependencias **y** levanta un servidor HTTP. `createApplicationContext` construye solo el contenedor: los providers, los repositorios, el `Pool` de `pg` y los hooks de ciclo de vida (`onModuleInit`, `onModuleDestroy`) funcionan igual, pero no hay puerto, controllers, guards ni pipes.

| Consecuencia | Detalle |
|---|---|
| Mismo código, varios procesos | Una sola imagen; cada proceso se arranca con su comando (`node dist/processes/relay.js`, etc.). Por eso sigue siendo un monolito. |
| Cada proceso importa su módulo raíz | El relay carga `OutboxRelayModule`; no carga controllers ni nada específico de HTTP. |
| No hay `GET /health` | La vitalidad y las métricas necesitan otro mecanismo (latido en logs, o un mini servidor solo para `/health` y `/metrics`). Se resuelve en las fases 6 y 9. |
| El proceso se mantiene vivo por sí mismo | Un servidor HTTP lo mantiene vivo con su socket. Aquí lo mantiene el bucle de polling o el consumidor de RabbitMQ; si no queda nada pendiente, Node termina. |
| Apagado ordenado | Con `enableShutdownHooks()`, una señal `SIGTERM` (por ejemplo `docker stop`) dispara `onModuleDestroy`: dejar de consumir, terminar el mensaje en curso y cerrar el pool. |
| Un pool por proceso | Las conexiones totales son la suma de los pools de todos los procesos y deben caber en el `max_connections` de PostgreSQL. |

### 7.2 Procesos de larga vida y de ejecución única

| Proceso | Tipo | Cómo termina |
|---|---|---|
| API | Larga vida | Por señal (`SIGTERM`) |
| Outbox Relay | Larga vida (bucle de polling) | Por señal |
| Worker | Larga vida (consumidores de RabbitMQ) | Por señal |
| Reconciliation Job | **Ejecución única** | Solo: código de salida 0 si fue bien, distinto de 0 si falló |

Un proceso de ejecución única arranca, hace su trabajo y sale; no queda nada esperando. No decide cuándo ejecutarse: lo lanza un **planificador externo** (el cron del sistema, `docker compose run --rm reconciliation` o la tarea programada del hosting; la elección se documenta en los ADR de las fases 8 y 9).

```ts
// src/processes/reconciliation.ts
async function main() {
  const app = await NestFactory.createApplicationContext(ReconciliationModule);
  let code = 0;
  try {
    await app.get(ReconciliationService).runOnce();
  } catch (error) {
    logger.error(error);
    code = 1;                      // el planificador ve que falló
  } finally {
    await app.close();             // cierra el pool; sin esto el proceso podría no terminar
  }
  process.exitCode = code;
}
main();
```

Reglas del job:

- **Idempotente:** ejecutarlo dos veces seguidas no cambia nada la segunda vez.
- **Protegido contra doble ejecución:** al arrancar toma un bloqueo consultivo de PostgreSQL (`pg_try_advisory_lock`); si ya hay otra ejecución en curso, registra el hecho y sale sin hacer nada.
- **Estado limpio en cada ejecución:** una fuga de memoria o un error no se acumulan entre ejecuciones, porque el proceso muere al terminar. La contrapartida es depender de un planificador externo.

## 8. Componentes del sistema y su función

### 8.1 Dependencias externas

| Componente | Función | Fase |
|---|---|---|
| **PostgreSQL** | Fuente de verdad: negocio, ledger, inbox, outbox, idempotencia. Aplica los invariantes con constraints. | 2 |
| **RabbitMQ** | Transporte de mensajes entre relay y workers. Colas durables, ACK manual, retry y DLQ. | 6 |
| **Stripe (modo test)** | Proveedor de pagos. Fuente de verdad del estado real del dinero (en test). | 4 |
| **Stripe CLI** | Reenvía y dispara webhooks hacia local para probar firmas, duplicados y desorden. | 5 |
| **Testcontainers** | Crea PostgreSQL y RabbitMQ efímeros por suite de tests. No va en el Compose. | 2 |
| **OpenTelemetry Collector** | Recibe señales OTLP de la app y las reparte a los backends. | 9 |
| **Prometheus / Tempo / Loki** | Almacenan métricas / trazas / logs. | 9 |
| **Grafana** | Paneles y alertas sobre los tres anteriores. | 9 |

### 8.2 Módulos de la aplicación

| Módulo | Función | Fase |
|---|---|---|
| `config` | Lee y valida variables de entorno al arrancar; falla rápido. | 0 |
| `common` | Utilidad **técnica** transversal: filtros de excepciones, interceptores, contexto de correlación. Sin lógica de negocio. | 0 |
| `shared-kernel` | Tipos de dominio compartidos y muy pequeños: `Money`, identificadores. Código puro. | 1 |
| `health` | Vida (`liveness`) y disponibilidad (`readiness`). | 0 / 9 |
| `payments` | Dominio del pago: estados, reglas, casos de uso, endpoints. | 1 |
| `gateway` | Puerto `PaymentGateway` y sus adaptadores: Fake y Stripe. Aísla al proveedor. Lo usan pagos, reembolsos y reconciliación. | 1 / 4 |
| `database` | `Pool` de `pg`, `TransactionManager` y utilidades SQL. | 2 |
| `idempotency` | Garantiza que una misma clave produzca un solo efecto; rechaza la misma clave con otro payload. | 3 |
| `auth` | Identifica al cliente de la API y expone su identidad para el ownership. | 4 |
| `webhooks` | Recibe webhooks, verifica la firma con el body crudo y entrega al inbox. | 5 |
| `inbox` | Registro durable y deduplicado de eventos entrantes. (Ver sección 9.) | 5 |
| `outbox` | Registro durable de eventos salientes y lógica del relay. (Ver sección 9.) | 6 |
| `messaging` | Conexión con RabbitMQ, topología de colas, publicador y base de consumidores. Sin reglas de negocio. | 6 |
| `ledger` | Libro contable de doble entrada, append-only. Único módulo que escribe en sus tablas. | 7 |
| `refunds` | Reembolsos totales y parciales, con su propio ciclo de estados y su límite contra lo capturado. | 7 |
| `reconciliation` | Compara con Stripe, clasifica discrepancias, corrige lo seguro y escala lo ambiguo. | 8 |
| `audit` | Registro append-only de **quién hizo qué** (actor, acción, recurso, id de request). | 3 |
| `observability` | Configuración de OpenTelemetry, logs estructurados y métricas. | 9 |
| `accounts` | Cuentas internas de clientes y su consulta. | 10 |
| `transfers` | Transferencias entre cuentas: reglas, estados y orquestación atómica. | 10 |

### 8.3 Tablas principales

| Tabla | Función | Fase |
|---|---|---|
| `payments` | Estado actual del pago, monto, moneda, referencia al proveedor, `version`. | 2 |
| `payment_events` | Historial de **cambios de estado** de cada pago (qué transición y por qué). | 2 |
| `idempotency_keys` | Clave por cliente y operación, hash del request, estado y recurso resultante. | 3 |
| `audit_log` | Quién ejecutó qué acción, sobre qué recurso. | 3 |
| `api_clients` | Clientes de la API con su credencial (almacenada con hash). | 4 |
| `inbox_events` | Eventos entrantes del proveedor, deduplicados por id externo. | 5 |
| `outbox_events` | Eventos salientes pendientes de publicar. | 6 |
| `processed_messages` | Mensajes ya procesados por cada consumidor, para deduplicar entregas repetidas. | 6 |
| `ledger_accounts` | Plan de cuentas contable. | 7 |
| `ledger_entries` y `ledger_lines` | Asientos (cabecera) y sus líneas de débito y crédito. Inmutables. | 7 |
| `refunds` | Reembolsos y su estado. | 7 |
| `reconciliation_runs` y `reconciliation_findings` | Ejecuciones del job y discrepancias halladas con su resolución. | 8 |
| `accounts` | Cuentas internas de clientes, con balance si se materializa. | 10 |
| `transfers` | Transferencias internas y su estado. | 10 |

`payment_events` y `audit_log` no son lo mismo: el primero cuenta la historia **del pago**; el segundo, la actividad **de los actores**.

La estructura columna por columna de cada tabla está en la sección 8.4.

### 8.4 Estructura de cada tabla

Es una **propuesta de partida**. La definición final sale de la migración de cada fase y de su ADR; si algo cambia, se actualiza aquí. Las migraciones las escribe el autor.

**Convenciones**

- **Identificadores:** `uuid` generado por la aplicación, de modo que el id existe antes del `INSERT` (sirve para claves estables hacia Stripe y para correlación). Las tablas de solo-agregar con orden natural (`payment_events`, `audit_log`, `ledger_lines`) usan `bigint GENERATED ALWAYS AS IDENTITY`.
- **Dinero:** `amount_minor BIGINT` más `currency CHAR(3)` (ISO 4217). Nunca `numeric` ni `float` para el monto.
- **Fechas:** `timestamptz`, siempre en UTC.
- **Estados:** `TEXT` con `CHECK`, nunca tipos `ENUM`: agregar un valor a un `CHECK` es una migración simple. El estado del pago se declara **una sola vez** como `DOMAIN payment_status AS text` con su `CHECK (VALUE IN (...))`, y lo usan `payments.status`, `payment_events.from_status` y `payment_events.to_status`. Así la lista vive en un solo sitio y solo guarda estados **internos** (el estado del proveedor se traduce antes de persistir). Para agregar un estado: `ALTER DOMAIN payment_status DROP CONSTRAINT ...` y `ADD CONSTRAINT ...` en el mismo archivo de migración, de modo que corran en una sola transacción. El resto de estados (idempotencia, webhooks, outbox, etc.) siguen con `TEXT` + `CHECK` propios, porque cada uno tiene su lista.
- **JSON:** `JSONB`.
- Todo es `NOT NULL` salvo que se indique. Las claves foráneas y las restricciones llevan nombre explícito.

#### `payments` (fase 2)

| Columna | Tipo | Notas |
|---|---|---|
| `id` | `uuid` PK | |
| `client_id` | `uuid` FK → `api_clients` | Se agrega en la fase 4 (ownership). |
| `status` | `payment_status` | Dominio con la lista final de estados (sección 11.2). |
| `amount_minor` | `bigint` | `CHECK (amount_minor > 0)`. Monto autorizado. |
| `currency` | `char(3)` | |
| `exponent` | `int` | `CHECK (exponent >= 0)`|
| `captured_minor` | `bigint` | Default 0. Desnormalizado; se actualiza en la misma transacción que la captura. |
| `refunded_minor` | `bigint` | Default 0. Desnormalizado; lo verifica la reconciliación. |
| `provider` | `text` | Por ejemplo `stripe`. |
| `provider_payment_id` | `text` NULL | Id del objeto en Stripe. Es nulo hasta que Stripe responde. |
| `failure_code` | `text` NULL | Motivo de rechazo, si lo hay. |
| `version` | `integer` | Default 0. Concurrencia optimista (fase 3). |
| `created_at`, `updated_at` | `timestamptz` | |

Restricciones e índices:

- `CHECK (captured_minor <= amount_minor)` y `CHECK (refunded_minor <= captured_minor)`.
- `UNIQUE (provider, provider_payment_id)` parcial, solo donde no es nulo.
- Índice `(client_id, created_at DESC, id)` para listar los pagos de un cliente con paginación por cursor.
- Índice parcial `(updated_at) WHERE status IN ('UNKNOWN', 'CREATION_PENDING', 'PROCESSING')` para que la reconciliación encuentre candidatos sin recorrer la tabla.

#### `payment_events` (fase 2)

Historia de cambios de estado **del pago**. Solo se agrega.

| Columna | Tipo | Notas |
|---|---|---|
| `id` | `bigint` identity PK | Da el orden. |
| `payment_id` | `uuid` FK → `payments` | |
| `from_status` | `payment_status` NULL | Nulo en la creación. El dominio acepta `NULL`. |
| `to_status` | `payment_status` | |
| `reason` | `text` | Por ejemplo `api.create`, `webhook.payment_intent.succeeded`, `reconciliation`. |
| `source_ref` | `text` NULL | Id del evento del proveedor o del mensaje que lo causó. |
| `correlation_id` | `text` NULL | |
| `occurred_at` | `timestamptz` | |

Restricciones e índices:

- `CHECK (from_status IS NOT NULL OR to_status = 'CREATION_PENDING')`: solo la creación puede venir sin estado anterior. La validez de los valores la da el dominio `payment_status`, no un `CHECK` repetido en esta tabla.
- Índice `(payment_id, id)`.

#### `idempotency_keys` (fase 3)

| Columna | Tipo | Notas |
|---|---|---|
| `id` | `uuid` PK | |
| `client_id` | `uuid` FK → `api_clients` | Se agrega en la fase 4; en la fase 3 aún no hay clientes. |
| `operation` | `text` | Por ejemplo `payments.create`, `payments.capture`, `refunds.create`. Es parte del alcance. |
| `key` | `text` | Valor enviado en `Idempotency-Key`. `CHECK` de longitud máxima. |
| `request_hash` | `text` | SHA-256 del request normalizado. |
| `status` | `text` | `IN_PROGRESS`, `COMPLETED`, `FAILED`. |
| `resource_type`, `resource_id` | `text`, `uuid` NULL | A qué recurso quedó asociada la operación. |
| `response_status`, `response_body` | `integer` NULL, `jsonb` NULL | Para reproducir la misma respuesta. |
| `locked_until` | `timestamptz` NULL | Para detectar una ejecución caída a mitad. |
| `created_at`, `completed_at`, `expires_at` | `timestamptz` | |

Restricciones e índices:

- **`UNIQUE (client_id, operation, key)`**: es el árbitro de la concurrencia. En la fase 3 es `UNIQUE (operation, key)`, y la fase 4 lo reemplaza al agregar `client_id`.
- Índice `(expires_at)` para la limpieza.

#### `audit_log` (fase 3)

Actividad **de los actores**. Solo se agrega.

| Columna | Tipo | Notas |
|---|---|---|
| `id` | `bigint` identity PK | |
| `occurred_at` | `timestamptz` | |
| `actor_type` | `text` | `api_client`, `system`, `reconciliation`. |
| `actor_id` | `text` NULL | |
| `action` | `text` | Por ejemplo `payment.capture`. |
| `resource_type`, `resource_id` | `text`, `text` | |
| `outcome` | `text` | `SUCCESS`, `DENIED`, `ERROR`. |
| `correlation_id` | `text` NULL | |
| `metadata` | `jsonb` NULL | Sin secretos ni datos de tarjeta. |

Índices `(resource_type, resource_id, id)` y `(actor_id, id)`.

#### `api_clients` (fase 4)

| Columna | Tipo | Notas |
|---|---|---|
| `id` | `uuid` PK | |
| `name` | `text` | |
| `credential_prefix` | `text` UNIQUE | Parte pública y corta de la credencial, para localizar la fila sin comparar contra todas. |
| `credential_hash` | `text` | Hash de la parte secreta. La credencial en claro se muestra una sola vez, al crearla. Se compara en tiempo constante. |
| `status` | `text` | `ACTIVE`, `REVOKED`. |
| `created_at`, `revoked_at` | `timestamptz`, `timestamptz` NULL | |

#### `inbox_events` (fase 5)

| Columna | Tipo | Notas |
|---|---|---|
| `id` | `uuid` PK | |
| `source` | `text` | `stripe`. |
| `external_event_id` | `text` | Por ejemplo `evt_...`. |
| `event_type` | `text` | |
| `payload` | `jsonb` | Solo lo necesario; sin datos sensibles innecesarios. |
| `provider_created_at` | `timestamptz` NULL | Cuándo ocurrió según el proveedor; ayuda a detectar eventos atrasados. |
| `status` | `text` | `RECEIVED`, `PROCESSED`, `IGNORED`, `FAILED`. |
| `error` | `text` NULL | |
| `attempts` | `integer` | Default 0. |
| `received_at`, `processed_at` | `timestamptz`, `timestamptz` NULL | |

Restricciones e índices:

- **`UNIQUE (source, external_event_id)`**: es lo que deduplica.
- Índice parcial `(received_at) WHERE status IN ('RECEIVED', 'FAILED')`.

#### `outbox_events` (fase 6)

| Columna | Tipo | Notas |
|---|---|---|
| `id` | `uuid` PK | Es el `message_id` que viaja a RabbitMQ y que usa `processed_messages`. |
| `seq` | `bigint` identity | Orden aproximado de inserción. No refleja el orden de confirmación entre transacciones, así que los consumidores no deben depender de él. |
| `aggregate_type`, `aggregate_id` | `text`, `text` | A qué entidad pertenece el evento. |
| `event_type` | `text` | Por ejemplo `payment.captured`. |
| `payload` | `jsonb` | |
| `headers` | `jsonb` | `correlation_id`, `causation_id` y contexto de traza. |
| `status` | `text` | `PENDING`, `PUBLISHED`. |
| `attempts` | `integer` | Default 0. |
| `available_at` | `timestamptz` | Para aplazar un reintento del relay. |
| `created_at`, `published_at` | `timestamptz`, `timestamptz` NULL | |

Índice parcial `(available_at, seq) WHERE status = 'PENDING'`: es el que usa el relay con `FOR UPDATE SKIP LOCKED`.

#### `processed_messages` (fase 6)

| Columna | Tipo | Notas |
|---|---|---|
| `consumer` | `text` | Nombre del consumidor, por ejemplo `ledger.payment-captured`. |
| `message_id` | `uuid` | |
| `processed_at` | `timestamptz` | |

`PRIMARY KEY (consumer, message_id)`. Índice `(processed_at)` para la limpieza.

#### `ledger_accounts` (fase 7)

| Columna | Tipo | Notas |
|---|---|---|
| `id` | `uuid` PK | |
| `code` | `text` | `psp_receivable`, `sales_revenue`, `refunds`, y una por cuenta de cliente en la fase 10. |
| `currency` | `char(3)` | Cada cuenta contable es de **una** moneda, para que el balance sea por moneda. |
| `account_type` | `text` | `ASSET`, `LIABILITY`, `REVENUE`, `EXPENSE`. |
| `owner_account_id` | `uuid` NULL FK → `accounts` | Solo para cuentas de clientes (fase 10). |
| `created_at` | `timestamptz` | |

`UNIQUE (code, currency)`.

#### `ledger_entries` (fase 7)

Cabecera del asiento. Inmutable.

| Columna | Tipo | Notas |
|---|---|---|
| `id` | `uuid` PK | |
| `entry_type` | `text` | `CAPTURE`, `REFUND`, `TRANSFER`, `REVERSAL`. |
| `reference_id` | `text` | Id de la operación de negocio que lo originó (pago, reembolso, transferencia). |
| `reversal_of` | `uuid` NULL FK → `ledger_entries` | Solo en un asiento compensatorio. |
| `description` | `text` NULL | |
| `correlation_id` | `text` NULL | |
| `created_at` | `timestamptz` | |

Restricciones:

- **`UNIQUE (entry_type, reference_id)`**: protege contra el doble asiento por una misma operación.
- `UNIQUE (reversal_of)` parcial, donde no es nulo: un asiento se reversa una sola vez.

#### `ledger_lines` (fase 7)

Inmutable.

| Columna | Tipo | Notas |
|---|---|---|
| `id` | `bigint` identity PK | |
| `entry_id` | `uuid` FK → `ledger_entries` | |
| `account_id` | `uuid` FK → `ledger_accounts` | |
| `side` | `text` | `DEBIT` o `CREDIT`. |
| `amount_minor` | `bigint` | `CHECK (amount_minor > 0)`. |
| `currency` | `char(3)` | Debe coincidir con la moneda de la cuenta. |
| `exponent` | `int` ||

Índices `(entry_id)` y `(account_id, id)` (este último para estados de cuenta).

Dos garantías que **no** se expresan con un `CHECK` de fila:

- **Que el asiento cuadre** (débitos igual a créditos por moneda) lo garantiza el dominio al construir el asiento, opcionalmente un trigger de restricción diferido, y la consulta de balance de comprobación.
- **La inmutabilidad** se impone con un trigger que rechaza `UPDATE` y `DELETE`, o quitando esos permisos al rol de la aplicación.

#### `refunds` (fase 7)

| Columna | Tipo | Notas |
|---|---|---|
| `id` | `uuid` PK | |
| `payment_id` | `uuid` FK → `payments` | |
| `client_id` | `uuid` FK → `api_clients` | |
| `amount_minor` | `bigint` | `CHECK (amount_minor > 0)`. |
| `currency` | `char(3)` | |
| `exponent` | `int` | `CHECK (exponent >= 0)`|
| `status` | `text` | `REQUESTED`, `PROCESSING`, `SUCCEEDED`, `FAILED`, `UNKNOWN`. |
| `provider_refund_id` | `text` NULL | |
| `reason` | `text` NULL | |
| `version` | `integer` | Default 0. |
| `created_at`, `updated_at` | `timestamptz` | |

Índices: `(payment_id)` y `UNIQUE (provider_refund_id)` parcial. El límite "la suma de reembolsos no supera lo capturado" se valida bloqueando la fila del pago con `FOR UPDATE` y sumando los reembolsos en estados `REQUESTED`, `PROCESSING`, `SUCCEEDED` y `UNKNOWN`.

#### `reconciliation_runs` (fase 8)

| Columna | Tipo | Notas |
|---|---|---|
| `id` | `uuid` PK | |
| `status` | `text` | `RUNNING`, `COMPLETED`, `FAILED`. |
| `started_at`, `finished_at` | `timestamptz`, `timestamptz` NULL | |
| `examined_count`, `corrected_count`, `escalated_count` | `integer` | Default 0. |
| `error` | `text` NULL | |

#### `reconciliation_findings` (fase 8)

| Columna | Tipo | Notas |
|---|---|---|
| `id` | `uuid` PK | |
| `run_id` | `uuid` FK → `reconciliation_runs` | |
| `payment_id` | `uuid` NULL FK → `payments` | Nulo si el objeto existe en Stripe pero no localmente. |
| `provider_ref` | `text` NULL | |
| `kind` | `text` | `STATE_MISMATCH`, `AMOUNT_MISMATCH`, `MISSING_LOCAL`, `MISSING_REMOTE`, `REFUND_MISMATCH`. |
| `local_value`, `remote_value` | `jsonb` NULL | Qué decía cada lado. |
| `resolution` | `text` | `AUTO_CORRECTED`, `ESCALATED`, `NO_ACTION`. |
| `notes` | `text` NULL | |
| `created_at`, `resolved_at` | `timestamptz`, `timestamptz` NULL | |

Índices `(run_id)` y parcial `(created_at) WHERE resolution = 'ESCALATED'`.

#### `accounts` (fase 10)

| Columna | Tipo | Notas |
|---|---|---|
| `id` | `uuid` PK | |
| `owner_client_id` | `uuid` FK → `api_clients` | |
| `currency` | `char(3)` | |
| `status` | `text` | `ACTIVE`, `FROZEN`, `CLOSED`. |
| `balance_minor` | `bigint` | Solo si el balance se materializa (ADR de la fase 10). `CHECK (balance_minor >= 0)`. |

| `exponent` | `int` | `CHECK (exponent >= 0)`|
| `ledger_account_id` | `uuid` FK → `ledger_accounts` | |
| `version` | `integer` | Default 0. |
| `created_at` | `timestamptz` | |

Si el balance se deriva del ledger, `balance_minor` no existe.

#### `transfers` (fase 10)


| Columna | Tipo | Notas |
|---|---|---|
| `id` | `uuid` PK | |
| `from_account_id`, `to_account_id` | `uuid` FK → `accounts` | `CHECK (from_account_id <> to_account_id)`. |
| `amount_minor` | `bigint` | `CHECK (amount_minor > 0)`. |
| `currency` | `char(3)` | Debe coincidir con la de ambas cuentas. |
| `exponent` | `int` | `CHECK (exponent >= 0)`|
| `status` | `text` | `COMPLETED`, `REVERSED`. La transferencia es atómica, así que no hay estado intermedio. |
| `created_by` | `uuid` FK → `api_clients` | |
| `ledger_entry_id` | `uuid` FK → `ledger_entries` | |
| `created_at` | `timestamptz` | |

Índices `(from_account_id, created_at)` y `(to_account_id, created_at)`.

## 9. Inbox y Outbox, explicados

Resuelven dos problemas distintos y opuestos. La confusión habitual viene de que el webhook usa los dos a la vez.

### 9.1 El problema que resuelve cada uno

**Outbox: salir sin perder ni inventar mensajes (dirección: hacia afuera).**
Cambiar la base de datos y publicar un mensaje en RabbitMQ son dos sistemas distintos. Si haces ambas cosas y una falla, queda un estado cambiado sin mensaje, o un mensaje sin estado. La solución es escribir el evento en una **tabla de la misma base**, dentro de **la misma transacción** que el cambio de estado. Otro proceso (el relay) lo publica después.

**Inbox: entrar sin procesar dos veces (dirección: hacia adentro).**
Stripe puede reenviar el mismo webhook, y RabbitMQ puede entregar el mismo mensaje más de una vez. Hay que recordar qué ya se vio. La solución es registrar cada evento entrante con una **clave única** (el id del evento). Un segundo intento choca con la clave y se ignora.

| | **Outbox** | **Inbox** |
|---|---|---|
| Dirección | Saliente | Entrante |
| Quién escribe | La lógica de negocio, junto con el cambio de estado | El receptor (API de webhooks, o el consumidor) |
| Quién lee | El **relay**, que publica en RabbitMQ | El **procesador**, que aplica el efecto |
| Clave única | Id del evento interno | Id del evento externo (por ejemplo, el de Stripe) |
| Va en la misma transacción que… | El cambio de estado que originó el evento | El efecto que provoca el evento |
| Protege contra | Perder o inventar mensajes | Procesar duplicados |
| Garantía resultante | Entrega **at-least-once** | **Idempotencia** del efecto |

Ninguno garantiza **orden**. El orden se protege con la máquina de estados: un evento atrasado no puede hacer retroceder el estado.

### 9.2 Dos usos de "inbox" en este proyecto

| Tabla | Para qué | Clave única | Se escribe cuando |
|---|---|---|---|
| `inbox_events` | **Recibo del webhook**: guarda el payload crudo de Stripe, su estado de procesamiento y errores | (`source`, `external_event_id`) | Llega el webhook |
| `processed_messages` | **Deduplicación del consumidor**: recuerda qué mensajes de RabbitMQ ya se aplicaron | (`consumer`, `message_id`) | Se aplica el efecto, **en la misma transacción** que este |

### 9.3 Recorrido completo de un webhook (desde la fase 6)

```text
Stripe ──webhook──► API
                     1. Verifica la firma con el body crudo
                     2. TRANSACCIÓN A:
                          INSERT inbox_events ... ON CONFLICT DO NOTHING
                          si era nuevo: INSERT outbox_events (evento interno)
                     3. Responde 2xx  (solo si la transacción A confirmó)
                          └─ si falla: responde 5xx y Stripe reintenta

Relay ── lee outbox_events pendientes (FOR UPDATE SKIP LOCKED)
      ── publica en RabbitMQ (mensaje persistente) y espera publisher confirm
      ── marca la fila como publicada (solo después de la confirmación)
         (si cae entre publicar y marcar, publicará de nuevo: por eso hay duplicados posibles)

Worker ── recibe el mensaje (ACK manual)
          TRANSACCIÓN B:
            INSERT processed_messages (consumer, message_id)  ← si ya existe: no repetir efecto
            aplica la transición de estado (validada por la máquina de estados)
            agrega el asiento del ledger si corresponde
            INSERT outbox_events (eventos que este cambio genera)
          ACK  (solo después de confirmar la transacción B)
          si falla: reintento con backoff y jitter → DLQ al agotarse
```

### 9.4 Por qué el webhook usa inbox **y** outbox

- El **inbox** es el *recibo duradero* del evento del proveedor y su deduplicación.
- El **outbox** es el *aviso interno* para que el resto del sistema lo procese de forma asíncrona, reutilizando el mismo relay, los mismos reintentos y la misma DLQ.

Alternativa posible: que el worker lea directamente `inbox_events` (usar el inbox como cola) y prescindir del outbox en este camino. Se descarta porque obliga a construir un segundo mecanismo de reintentos. Se registra como ADR.

### 9.5 Cómo se construye por fases

- **Fase 5:** solo existe el inbox. El webhook verifica la firma, inserta en `inbox_events` y **aplica la transición en la misma transacción** antes de responder 2xx. No hay aún RabbitMQ.
- **Fase 6:** se agrega el outbox. El webhook pasa a *inbox + outbox* y el procesamiento se mueve al worker.

### 9.6 Retención

`inbox_events`, `outbox_events` y `processed_messages` crecen sin parar. Se define una política de limpieza (por ejemplo, borrar publicados con más de N días) sin romper la deduplicación vigente.

## 10. Estructura de carpetas

### 10.1 Reglas generales

- **Organizar por módulo de negocio**, no por tipo técnico.
- Dentro de un módulo, crear **solo las capas que ya tienen contenido**. No se crean módulos ni carpetas vacías por adelantado.
- Un módulo nuevo aparece en la fase que lo necesita (columna "Fase" de la sección 8).
- Nada de `utils/`, `helpers/` ni `shared/` genéricos: se convierten en cajones de sastre.

### 10.2 Árbol

```text
.
├── .github/                    workflows de CI, plantilla de PR, dependabot.yml
├── docs/
│   ├── adr/                    decisiones de arquitectura (ADR-001-….md)
│   ├── architecture/           diagramas y este documento
│   └── runbooks/               un runbook por escenario operativo
├── db/
│   └── migrations/             migraciones .sql numeradas (fuera de src: no se compilan)
├── infra/                      configuración de Collector, Prometheus, Tempo, Loki, Grafana
├── docker-compose.yaml         servicios de larga vida para desarrollo
├── src/
│   ├── processes/              entrypoints: api, relay, worker, reconciliation
│   ├── config/
│   ├── common/
│   │   ├── errors/             tipos de error compartidos
│   │   ├── filters/            traducción de errores a HTTP
│   │   └── logging/            logger y contexto de correlación
│   ├── shared-kernel/
│   │   └── money/              Money y exponentes de moneda
│   ├── database/               Pool, TransactionManager, utilidades SQL
│   ├── payments/
│   │   ├── domain/             entidad, máquina de estados, errores de dominio
│   │   ├── application/        casos de uso y puertos (interfaces)
│   │   ├── infrastructure/     repositorio con pg
│   │   ├── presentation/       controllers, DTOs, mapeo a respuesta
│   │   └── payments.module.ts
│   ├── gateway/
│   │   ├── application/        puerto PaymentGateway y tipos de resultado
│   │   └── infrastructure/     fake/ y stripe/
│   ├── refunds/                misma forma que payments
│   ├── ledger/                 domain, application, infrastructure
│   ├── accounts/               misma forma que payments
│   ├── transfers/              misma forma que payments
│   ├── idempotency/
│   ├── audit/
│   ├── auth/
│   ├── webhooks/               controller, verificación de firma, procesadores por tipo de evento
│   ├── inbox/
│   ├── outbox/                 repositorio de outbox y relay
│   ├── messaging/              rabbitmq/: conexión, topología, publicador, base de consumidores
│   ├── reconciliation/
│   ├── observability/
│   ├── health/
│   └── app.module.ts
└── test/
    ├── unit/
    ├── integration/            con Testcontainers
    ├── concurrency/
    └── e2e/
```

### 10.3 Qué va y qué no va en cada carpeta

| Carpeta | Qué va | Qué NO va |
|---|---|---|
| `processes/` | Un archivo de arranque por proceso que ensambla módulos y arranca | Lógica de negocio |
| `config/` | Lectura y validación de variables de entorno | Valores por defecto de secretos |
| `common/` | Utilidad técnica transversal (filtros, interceptores, logging) | Reglas de negocio; imports desde módulos de negocio |
| `shared-kernel/` | Tipos de dominio compartidos y muy pequeños (`Money`) | Decoradores de NestJS; cualquier cosa que solo use un módulo |
| `database/` | `Pool`, `TransactionManager`, helpers de SQL | Consultas de negocio (esas viven en el repositorio de cada módulo) |
| `<módulo>/domain/` | Entidades, objetos de valor, máquina de estados, errores de dominio | NestJS, `pg`, Stripe, RabbitMQ, I/O de cualquier tipo |
| `<módulo>/application/` | Casos de uso, orquestación, puertos (interfaces), límites de transacción | SQL, SDK de Stripe, `amqplib`, tipos HTTP |
| `<módulo>/infrastructure/` | Repositorios con `pg`, adaptadores de Stripe y RabbitMQ | Reglas de negocio |
| `<módulo>/presentation/` | Controllers, DTOs, validación de entrada, formato de respuesta | Reglas de negocio; acceso a repositorios |
| `gateway/` | El puerto del proveedor y sus adaptadores (Fake, Stripe) | Tipos del SDK de Stripe fuera de `infrastructure/stripe/` |
| `messaging/` | Mecánica de RabbitMQ (conexión, topología, publicar, consumir) | Qué hace un mensaje de negocio (eso es de cada módulo) |
| `db/migrations/` | SQL versionado y numerado | Código TypeScript |
| `docs/adr/` | Una decisión por archivo: contexto, opciones, decisión, consecuencias, riesgos | Documentación de uso general |
| `test/` | Pruebas organizadas por tipo | Utilidades de producción |

### 10.4 Reglas de dependencia

| Capa | Puede importar | NO puede importar |
|---|---|---|
| `domain` | `shared-kernel` y su propio dominio | `application`, `infrastructure`, `presentation`, `@nestjs/*`, `pg`, `stripe`, `amqplib` |
| `application` | `domain`, `shared-kernel`, sus puertos, y la API pública de otros módulos | `infrastructure`, `pg`, `stripe`, `amqplib`. Se permite `@Injectable()` como marca de inyección y nada más de NestJS. |
| `infrastructure` | `application` (implementa sus puertos), `domain`, librerías externas | `presentation` |
| `presentation` | `application`, DTOs | `infrastructure`, repositorios |
| `*.module.ts` | Todo lo de su módulo: es donde se enlaza cada puerto con su implementación | Lógica |
| `common`, `shared-kernel` | Solo librerías estándar | Módulos de negocio |

#### Entre módulos

Se comunican por la **API pública de aplicación** que exportan o por **eventos** (outbox). Un módulo nunca importa el repositorio de otro ni consulta sus tablas. Solo `ledger` toca las tablas del ledger.

Sí se importa algo del otro módulo; lo que cambia es **qué**. Un repositorio expone operaciones con forma de **almacenamiento** (`insertEntry`, `insertLine`). La API de un módulo expone operaciones con forma de **intención de negocio** (`recordCapture`, `getBalance`):

```ts
// ❌ payments decide cómo se contabiliza una captura (regla del ledger fuera del ledger)
await ledgerRepo.insertEntry({ id, reference: paymentId });
await ledgerRepo.insertLine({ entryId: id, account: 'psp_receivable', side: 'DEBIT',  amount });
await ledgerRepo.insertLine({ entryId: id, account: 'sales_revenue',  side: 'CREDIT', amount });

// ✅ payments dice qué pasó; ledger decide los asientos y garantiza que cuadran
await ledgerApi.recordCapture(paymentId, amount);
```

- **Se usa la API** cuando se necesita una respuesta ahora (por ejemplo, un saldo). **Se usa un evento** cuando se avisa de un hecho y otro módulo debe reaccionar (por ejemplo, `payment.captured`).
- **Prueba de que está bien hecho:** si los métodos de la API son los del repositorio con otro nombre, no sirve de nada. Los métodos hablan el lenguaje del dominio, no el del almacenamiento.
- **Qué se gana:** las reglas viven en un solo lugar; el interior del módulo puede cambiar sin romper a los demás; los tests del llamador usan un doble de una sola línea; y el módulo puede separarse algún día.
- **Cómo se hace cumplir:** cada módulo expone un `index.ts` con lo público, y una regla de lint (por ejemplo `no-restricted-imports` con patrones) hace fallar el CI ante imports a sus carpetas internas. La configuración exacta se decide en el ADR de modular monolith (fase 1).

#### Transacciones

El límite lo abre el caso de uso mediante un puerto `TransactionManager`, implementado en `database/`. El caso de uso decide qué va junto; no sabe que existe `pg`.

```ts
// application/ports/transaction-manager.ts
export interface TransactionManager {
  run<T>(fn: (tx: Tx) => Promise<T>): Promise<T>;
}

// caso de uso
return this.tx.run(async (tx) => {
  const p = await this.payments.findByIdForUpdate(cmd.paymentId, tx);
  p.capture(cmd.amount);
  await this.payments.save(p, tx);
  await this.outbox.add(event, tx);          // mismo COMMIT que el cambio de estado
});

// database/pg-transaction-manager.ts
async run<T>(fn: (tx: PoolClient) => Promise<T>): Promise<T> {
  const client = await this.pool.connect();  // UNA conexión para toda la transacción
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();                        // siempre se devuelve al pool
  }
}
```

Cómo recibe el *client* cada repositorio es una decisión de diseño de la fase 2, que se documenta:

```ts
// Opción 1: parámetro explícito. Verboso, pero se ve qué corre dentro de la transacción.
await this.payments.save(p, tx);

// Opción 2: AsyncLocalStorage. Menos código, pero un repositorio puede unirse a una transacción sin que se note.
const q = store.getStore() ?? this.pool;
await q.query('UPDATE payments SET ...');
```

El riesgo que ambas deben evitar: si un repositorio hace `pool.query(...)`, el pool le asigna **otra conexión** distinta a la del `BEGIN`; esa escritura queda fuera de la transacción y no se revierte con el rollback.

### 10.5 Cuándo aparece cada carpeta

| Fase | Se crea |
|---|---|
| 0 | Raíz del repo, `.github/`, `docs/adr/`, `config/`, `common/`, `health/`, `processes/api`, `test/unit`, `test/e2e` |
| 1 | `shared-kernel/money`, `payments/` (domain, application, infrastructure en memoria, presentation), `gateway/` con el Fake |
| 2 | `database/`, `db/migrations/`, `docker-compose.yaml`, `test/integration`, repositorio con `pg` |
| 3 | `idempotency/`, `audit/`, `test/concurrency` |
| 4 | `auth/`, `gateway/infrastructure/stripe`, página de demostración |
| 5 | `webhooks/`, `inbox/` |
| 6 | `outbox/`, `messaging/`, `processes/relay`, `processes/worker` |
| 7 | `ledger/`, `refunds/` |
| 8 | `reconciliation/`, `processes/reconciliation` |
| 9 | `observability/`, `infra/`, `docs/runbooks/`, Dockerfile |
| 10 | `accounts/`, `transfers/` |

## 11. Reglas de diseño por componente

### 11.1 Money

Enteros en unidades menores más moneda explícita. Nunca `float`. No asumir dos decimales: cada moneda tiene su exponente (ISO 4217); `DOP` y `USD` usan dos, pero el código lo lee de una tabla. Encapsula suma, resta, comparación y validación de moneda; mezclar monedas lanza un error. En PostgreSQL se guarda como `BIGINT`; `pg` lo devuelve como texto, así que la conversión a `bigint` o `number` debe garantizar un valor seguro.

```ts
0.1 + 0.2                                  // 0.30000000000000004: por eso nunca float

const EXPONENTS = { DOP: 2, USD: 2, JPY: 0, KWD: 3 } as const;   // tabla ISO 4217, nunca "* 100"
Money.parse('10.50', 'DOP').minor;         // 1050n
Money.parse('10', 'JPY').minor;            // 10n: el yen no tiene decimales
Money.parse('1', 'USD').add(Money.parse('1', 'DOP'));   // lanza error: monedas distintas

const { rows } = await client.query('SELECT amount_minor FROM payments WHERE id = $1', [id]);
rows[0].amount_minor;                      // '1050': texto, no number
BigInt(rows[0].amount_minor);              // exacto
// Number('9007199254740993') daría 9007199254740992: se perdería un centavo sin avisar
```

Además, `JSON.stringify` no serializa `bigint`: en las respuestas HTTP el monto sale como texto (por ejemplo `"1050"`) y se documenta en el contrato de la API.

### 11.2 Estados de pago

Máquina de estados explícita. Candidatos: `CREATION_PENDING`, `REQUIRES_ACTION`, `REQUIRES_CONFIRMATION`, `PROCESSING`, `AUTHORIZED`, `CAPTURED`, `CANCELLED`, `PARTIALLY_REFUNDED`, `REFUNDED`, `FAILED`, `UNKNOWN`. La lista final sale del flujo de Stripe implementado; no se copian mecánicamente los estados del proveedor.

- **`UNKNOWN`** es un resultado incierto (por ejemplo, un timeout tras enviar la solicitud). **No equivale a `FAILED`.**
- Las transiciones se validan en el dominio.
- Un evento atrasado no hace retroceder el estado.

### 11.3 Payment Gateway

Puerto con: crear intención, consultar, confirmar cuando aplique, capturar, cancelar, reembolsar y recuperar el estado de una operación. Implementaciones: Fake determinista (aprueba, rechaza, da timeout, se demora) y Stripe en modo test. Los resultados modelan **éxito, rechazo, incierto y error recuperable**, no solo "devuelve o lanza".

### 11.4 Idempotencia

Se persisten: cliente (alcance), clave, hash del request normalizado, estado del procesamiento, referencia al resultado y fechas de creación y expiración.

- Misma clave y mismo payload: devuelve el recurso asociado, o indica que sigue en proceso.
- Misma clave y distinto payload: se rechaza.
- La unicidad la impone PostgreSQL, no la memoria.
- Se define el comportamiento ante solicitudes **concurrentes** con la misma clave.

La idempotencia local y la clave enviada a Stripe están relacionadas pero son mecanismos distintos.

#### Qué problema resuelve

Las peticiones se repiten sin que nadie lo decida: un timeout hace que el cliente reintente sin saber si la primera llegó; un balanceador reenvía; un usuario hace doble clic; un broker reentrega un mensaje. Sin idempotencia, cada repetición de "cobrar DOP 500" crea otro cobro.

Una operación es **idempotente** cuando ejecutarla varias veces deja el mismo estado que ejecutarla una vez. En HTTP, `GET`, `PUT` y `DELETE` lo son por definición; `POST` no, y por eso se le agrega este mecanismo.

#### De dónde sale la clave

La genera **quien repite**, no quien recibe. Solo el emisor sabe si dos peticiones iguales son "la misma intención reintentada" o "dos compras idénticas a propósito": dos cobros seguidos de DOP 500 son legítimos y el servidor no puede distinguirlos por el contenido.

- El cliente genera un UUID v4 por **operación lógica**, antes del primer intento, y lo envía en la cabecera `Idempotency-Key` (el mismo nombre que usa Stripe).
- En cada reintento de esa operación reenvía **la misma clave y el mismo cuerpo**.
- Una operación nueva usa una clave nueva. Una clave nunca se reutiliza para otra cosa.
- No se construye con datos que cambian entre reintentos (la hora, un contador).

No todas las claves las genera el cliente. En cada capa hay un tipo de repetición y una clave distinta:

| Capa | Quién repite | Clave | Quién la genera | Dónde se deduplica |
|---|---|---|---|---|
| API HTTP (crear pago, capturar, reembolsar, transferir) | El cliente, al reintentar | `Idempotency-Key` (UUID) | El cliente | `idempotency_keys`, `UNIQUE (client_id, operation, key)` |
| Llamada saliente a Stripe | Nuestro backend, al reintentar o reanudar | Clave estable derivada, por ejemplo `payment:<id>:create` | Nuestro backend | Stripe |
| Webhook entrante | Stripe, al reentregar | `event.id` | Stripe | `inbox_events`, `UNIQUE (source, external_event_id)` |
| Mensaje de RabbitMQ | El broker, al reentregar | `message_id` (el `id` de la fila del outbox) | Quien lo publica | `processed_messages`, `PRIMARY KEY (consumer, message_id)` |
| Asiento del ledger | Un evento duplicado | Operación de negocio (tipo e id) | El ledger | `ledger_entries`, `UNIQUE (entry_type, reference_id)` |

Es la misma idea en todas partes: **una clave que identifica la intención, y una restricción `UNIQUE` en la base de datos que decide quién gana**.

#### El mecanismo en la API, paso a paso

1. Llega la petición con la clave K y el cuerpo B. Se calcula `request_hash` como el SHA-256 de la forma normalizada del request (método, ruta y cuerpo con las claves ordenadas y sin espacios), de modo que dos cuerpos equivalentes den el mismo hash.
2. Se intenta tomar la clave, en la misma transacción que crea el recurso:

   ```sql
   INSERT INTO idempotency_keys (id, client_id, operation, key, request_hash, status, expires_at)
   VALUES ($1, $2, $3, $4, $5, 'IN_PROGRESS', now() + interval '24 hours')
   ON CONFLICT (client_id, operation, key) DO NOTHING
   RETURNING id;      -- 1 fila: esta petición es la dueña de la clave; 0 filas: ya existía
   ```

3. **Si devolvió una fila**, la petición es la dueña: ejecuta la operación, guarda el resultado y marca la clave como `COMPLETED`.
4. **Si no devolvió filas**, se lee la fila existente y se decide:

   | Fila existente | Hash | Respuesta |
   |---|---|---|
   | `COMPLETED` | Igual | La misma respuesta guardada (mismo código y cuerpo). No se ejecuta nada. |
   | Cualquiera | Distinto | Se rechaza (propuesta: 422): la clave ya se usó con otro cuerpo. |
   | `IN_PROGRESS` | Igual | Sigue en proceso: 409 con `Retry-After`. No se ejecuta otra vez. |
   | `IN_PROGRESS` con `locked_until` vencido | Igual | La ejecución anterior cayó a mitad: se reanuda desde el estado persistido. |

**Por qué la unicidad la impone PostgreSQL y no la memoria.** Con dos peticiones simultáneas con la misma clave, ambas llegan al `INSERT`; la restricción `UNIQUE` hace que la segunda espere a que la primera termine su transacción y, si esta confirmó, no inserte nada. Un "primero consulto y luego inserto" deja una ventana entre ambos pasos donde las dos creen ser las dueñas.

#### Qué se decide en el ADR de idempotencia (fase 3)

- **Qué respuesta se guarda y qué errores.** Una opción, como la documenta Stripe, es guardar el resultado de la primera ejecución, sea éxito o error, y no guardar nada si la validación falló antes de ejecutar. Verificar en su documentación vigente al implementar.
- **Qué hacer con una ejecución en curso:** responder 409 de inmediato o esperar un tiempo acotado.
- **Cuánto duran las claves** (`expires_at`): suficiente para cubrir los reintentos razonables de un cliente; Stripe elimina las suyas pasadas al menos 24 horas. La limpieza es el ticket F3.10.
- **Qué se hace si la ejecución cae a mitad:** el `locked_until` y la reanudación de la tabla anterior.

#### Dos claves, dos mecanismos, en el flujo con Stripe

En la creación de un pago (fase 4) conviven una clave local y una clave hacia Stripe:

| | Clave local | Clave hacia Stripe |
|---|---|---|
| La genera | El cliente | Nuestro backend |
| Protege contra | Un reintento del cliente | Un reintento o reanudación de nuestro backend |
| Se aplica en | `idempotency_keys` | Stripe |
| Forma | UUID aleatorio por operación | Determinista, derivada del id del pago y de la operación |

La clave hacia Stripe **no puede ser aleatoria por intento**: si lo fuera, reintentar tras un timeout crearía un segundo cobro en Stripe. Al derivarla del id del pago (que ya existe, gracias a `CREATION_PENDING`), el reintento envía exactamente la misma clave y Stripe devuelve el resultado de la primera llamada.

#### Errores comunes

- **Consultar y luego insertar** sin una restricción `UNIQUE`: dos peticiones simultáneas pasan la consulta.
- **No acotar la clave al cliente:** la clave de un cliente podría chocar con la de otro o revelar su existencia.
- **No comparar el hash:** la misma clave con otro cuerpo devolvería un resultado que no corresponde a lo pedido.
- **Guardar la clave en una transacción distinta del efecto**, sin plan de recuperación: una caída entre ambas deja un efecto sin clave o una clave sin efecto.
- **Generar la clave con la hora o un contador:** cada reintento la cambia y no protege de nada.
- **Idempotencia en memoria:** se pierde al reiniciar el proceso y no funciona con más de una instancia.
- **Que el cliente trate el 409 de "en proceso" como un fallo** y genere una clave nueva: crea el duplicado que se quería evitar.

### 11.5 Control de concurrencia

Cada mecanismo responde a un escenario identificado y probado:

- `UNIQUE` para invariantes de unicidad.
- `SELECT … FOR UPDATE` para serializar operaciones sobre filas.
- Actualizaciones condicionales para operaciones atómicas.
- Columna `version` (concurrencia optimista) cuando conviene detectar escrituras concurrentes sin bloquear.
- Nivel de aislamiento documentado con sus consecuencias.

No se aplican optimista y pesimista indiscriminadamente.

### 11.6 Outbox, relay y workers

Ver secciones 7 y 9. Reglas adicionales:

- El relay reclama filas con `FOR UPDATE SKIP LOCKED`, para que varias instancias no tomen la misma.
- Publica mensajes persistentes con publisher confirms y marca como publicado solo tras la confirmación.
- Colas y exchanges durables, ACK manual, prefetch limitado, reintentos acotados con backoff y jitter, DLQ, `correlation_id` y `causation_id`, y apagado ordenado.
- **El ACK se envía después de confirmar la transacción** que guarda el efecto y el registro de deduplicación.

### 11.7 Ledger de doble entrada

Solo se agregan filas: un asiento confirmado no se edita ni se borra, y las correcciones son **asientos compensatorios**.

- Cada asiento cuadra por moneda: débitos igual a créditos, sin mezclar monedas.
- Cada asiento referencia la operación de negocio que lo originó, con protección contra duplicados.
- Las filas son inmutables una vez confirmadas.

El plan de cuentas y el significado económico de cada asiento se documentan en un ADR. Propuesta de partida (supuesto educativo, no contabilidad real):

| Operación | Débito | Crédito |
|---|---|---|
| Captura de pago | `psp_receivable` (activo: lo que el proveedor nos debe) | `sales_revenue` |
| Reembolso confirmado | `refunds` (reduce ingresos) | `psp_receivable` |
| Transferencia interna A → B | cuenta de A (reduce lo que la plataforma debe a A) | cuenta de B |

Capturar un pago no significa que los fondos estén liquidados o disponibles.

### 11.8 Reembolsos

Totales y parciales. La suma de reembolsos confirmados no puede superar lo capturado, ni siquiera con operaciones concurrentes. Se distinguen solicitud, procesamiento, éxito, fallo y resultado incierto: solicitar un reembolso no significa que Stripe lo haya completado. Un reembolso confirmado genera un asiento compensatorio.

### 11.9 Transferencias internas

Validan titularidad y permisos, que origen y destino sean elegibles, importe positivo y misma moneda; impiden saldo negativo; son idempotentes; registran débito y crédito en el ledger de forma atómica; escriben el evento en el outbox en la misma transacción; y toleran solicitudes concurrentes sin gastar dos veces el mismo saldo. El balance se deriva del ledger o se materializa; si se materializa, se documenta cómo se garantiza su consistencia con los asientos.

**Orden de bloqueo.** Un *deadlock* ocurre entre dos transacciones concurrentes, cada una en su conexión, y se produce porque `FOR UPDATE` mantiene el bloqueo **hasta el `COMMIT`**:

```sql
-- Transacción 1 (A → B)                              -- Transacción 2 (B → A)
BEGIN;                                                BEGIN;
SELECT * FROM accounts WHERE id='A' FOR UPDATE;       -- T1 tiene A
                                                      SELECT * FROM accounts WHERE id='B' FOR UPDATE;   -- T2 tiene B
SELECT * FROM accounts WHERE id='B' FOR UPDATE;       -- T1 espera a T2
                                                      SELECT * FROM accounts WHERE id='A' FOR UPDATE;   -- T2 espera a T1
-- Ninguna avanza. PostgreSQL lo detecta (≈1 s) y aborta una: ERROR: deadlock detected
```

Cada transacción bloqueó "primero el origen, luego el destino"; como los orígenes son distintos, el orden se cruza. La solución es bloquear siempre en el mismo orden, sin importar el sentido:

```ts
const [first, second] = [from, to].sort();   // siempre el id menor primero
await this.accounts.lockForUpdate(first, tx);
await this.accounts.lockForUpdate(second, tx);
```

Con ese orden las dos transferencias intentan bloquear primero la misma cuenta: una espera a la otra y no puede formarse un ciclo.

### 11.10 Reconciliación

Job de ejecución única (sección 7.2), lanzado periódicamente e idempotente, que busca operaciones en estados inciertos o pendientes por demasiado tiempo, consulta a Stripe, compara identificadores, importes, moneda, capturas y reembolsos, y aplica transiciones válidas o registra el caso para revisión. Guarda el historial de cada ejecución y corrección. **No corrige en silencio datos ambiguos.**

### 11.11 Observabilidad

Se incorpora por etapas: logs estructurados, correlation IDs, métricas técnicas y de negocio, trazas distribuidas, y luego paneles y alertas. OpenTelemetry instrumenta; Collector, Prometheus, Tempo, Loki y Grafana se agregan en la fase 9. Nunca se registran secretos, datos de tarjeta, tokens ni datos personales innecesarios.

## 12. Flujos principales

### 12.1 Creación y procesamiento de un pago

Hay dos variantes. Se construye primero la síncrona (fase 4) y se migra a la asíncrona (fase 6).

**Variante síncrona (fase 4)**

1. La API valida la solicitud y la idempotencia.
2. **Transacción 1:** crea el pago en `CREATION_PENDING` y guarda la clave de idempotencia. Se confirma.
3. Fuera de transacción, llama a Stripe con una clave de idempotencia **estable derivada del pago**.
4. **Transacción 2:** guarda el id del proveedor y el resultado.
5. Si el proceso cae o hay timeout entre 3 y 4, el pago queda en `CREATION_PENDING` o `UNKNOWN`. Al **reintentar con la misma clave**, se repite la llamada a Stripe con la misma clave estable, que devuelve el mismo objeto; la reconciliación (fase 8) recupera los que nadie reintente.

**Variante asíncrona preferida (fase 6)**

1. La API valida y crea el pago en `CREATION_PENDING` más la clave de idempotencia más `PaymentCreationRequested` en el outbox, en una transacción.
2. El relay publica el evento.
3. El **worker de comandos** llama a Stripe fuera de transacción, con clave estable.
4. Persiste el resultado en una transacción corta.
5. El cliente consulta el estado.
6. Los webhooks completan el ciclo vía inbox y outbox.
7. La reconciliación recupera resultados inciertos o eventos perdidos.

En ambas variantes, el intervalo entre guardar localmente y hablar con Stripe tiene una solución documentada (ADR).

### 12.2 Webhook

Ver 9.3. Pasos: body crudo, firma, inbox con deduplicación, outbox, confirmación de la transacción, respuesta 2xx, procesamiento por el worker y efecto atómico (transición, asiento, evento).

### 12.3 Captura y ledger

Cuando se confirma una captura: validar estado y operación; en **una transacción**, actualizar el estado, crear el asiento balanceado, registrar el evento de negocio e insertar el evento en el outbox; confirmar.

### 12.4 Transferencia interna

1. Recibir la solicitud con clave idempotente.
2. Validar cliente, cuentas, importe y moneda.
3. Abrir transacción.
4. Bloquear las cuentas **en un orden fijo** (por ejemplo, por id), para evitar interbloqueos entre A→B y B→A.
5. Verificar fondos.
6. Crear la transferencia.
7. Registrar débito y crédito balanceados.
8. Actualizar el balance materializado si existe.
9. Insertar el evento en el outbox.
10. Confirmar y responder con el resultado persistido.

## 13. Fases de implementación

Cada fase deja algo funcionando, con criterios verificables. No se avanza a más infraestructura si los invariantes de la fase actual no están probados. Ritmo orientativo: unas 14 semanas a 5–7 horas por semana; se avanza por "Listo cuando", no por calendario.

| Fase | Tema | Entregable verificable |
|---|---|---|
| 0 | Arranque en NestJS y calidad base | Un clon limpio instala, prueba y arranca; CI verde |
| 1 | Dominio y API en memoria | Pagos creados y consultados, con Money y estados probados |
| 2 | PostgreSQL | Persistencia real con transacciones |
| 3 | Idempotencia y concurrencia | Duplicados y concurrentes probados |
| 4 | Stripe en modo test | Flujo de pago integrado y resultados inciertos tratados |
| 5 | Webhooks e Inbox | Webhooks seguros, deduplicados y tolerantes a desorden |
| 6 | Outbox, RabbitMQ y workers | Procesamiento asíncrono durable |
| 7 | Ledger y reembolsos | Contabilidad de pagos y reembolsos |
| 8 | Reconciliación | Recuperación de operaciones inciertas |
| 9 | Operación | Sistema desplegado, observable y con fallos probados |
| 10 | Cuentas y transferencias | Transferencias atómicas con ledger |

### Fase 0 — Arranque en NestJS y calidad base
**Se hace:** repositorio público; scaffold de NestJS con TypeScript estricto; ADR de tooling (sistema de módulos, ejecutor de tests, compilador; ver nota abajo); ESLint, Prettier y verificación de tipos; CI; secret scanning con push protection; ramas cortas y PR con plantilla; `GET /health`; validación de configuración; README, `CLAUDE.md` y bitácora.

**Se aprende:**

- Cómo arranca Node, qué hacen `package.json`, los scripts y el lockfile, y la diferencia entre CommonJS y ESM.
- Qué papel cumple cada herramienta del scaffold: la CLI de Nest (build y start), el compilador (`tsc` o SWC), el ejecutor de tests y por qué la metadata de decoradores importa.
- El ciclo de vida de un request en NestJS (middleware → guard → interceptor → pipe → controller → filtro de excepciones), siguiéndolo con breakpoints.
- Inyección de dependencias: providers, módulos y `@Injectable()`.
- Flujo de trabajo profesional: ramas cortas, PR con plantilla, CI obligatorio y secret scanning.

**Listo cuando:** un clon limpio instala, prueba y arranca siguiendo el README, el CI falla ante un error y `main` exige los checks en verde.

**Nota sobre el ADR de tooling.** El scaffold de NestJS ya trae Jest con `ts-jest` y el script `npm run test`, así que los tests corren desde el primer día. Lo que no hace el comando `nest` (`nest start`, `nest build`) es ejecutar tests: los ejecuta Jest, cableado por el scaffold. La decisión del ADR es mantener Jest o cambiarlo. Si se cambia a Vitest u otro ejecutor basado en `esbuild`, hay una trampa: Nest necesita que el compilador emita la metadata de decoradores (`emitDecoratorMetadata`), y `esbuild` no lo hace; sin configurar SWC o `tsc`, la inyección de dependencias entrega `undefined` donde se esperaba un servicio.

> **Actualización (2026-12-04):** el repositorio corre Vitest 4 sobre Vite 8, que transforma con Oxc (no con `esbuild`) y sí emite la metadata sin SWC. Decisión y evidencia en [ADR-001](../adr/0001-tooling-base.md).

### Fase 1 — Dominio y API en memoria
**Se hace:** `Money`; máquina de estados; puerto y Fake del gateway; repositorio en memoria; casos de uso y endpoints de crear y consultar pagos con DTOs validados; manejo de errores; experimentos de runtime; SonarQube, Dependabot y CodeQL; ADRs de modular monolith y de representación monetaria.

**Se aprende:**

- TypeScript estricto: `unknown` frente a `any`, uniones discriminadas, y por qué las interfaces no existen en runtime (de ahí los DTOs validados).
- Los dos ejes de la arquitectura: monolito modular y Ports & Adapters, y por qué un módulo habla con otro en términos de intención de negocio y no con su repositorio (secciones 4.7 y 10.4).
- `Money`: por qué no `float`, exponentes por moneda (ISO 4217) y `bigint`.
- Máquinas de estados e invariantes en un dominio puro, probado sin infraestructura.
- Event loop, `async`/`await` y condiciones de carrera entre `await`, reproducidas con una idempotencia ingenua en memoria.
- Qué ocurre cuando la CPU bloquea el event loop (`/health` se congela).

**Listo cuando:** hay tests para transiciones inválidas y mezcla de monedas, un timeout del Fake deja el pago en `UNKNOWN`, y puedes explicar por qué un bucle pesado congeló `/health`.

### Fase 2 — PostgreSQL
**Se hace:** Compose con PostgreSQL; módulo de base de datos; migraciones; `TransactionManager`; repositorio con `pg`; tests con Testcontainers; migraciones y tests en CI; experimentos de pool y rollback.

**Se aprende:**

- Pool de conexiones: una conexión por transacción, y por qué `pool.query` dentro de una transacción escapa de ella.
- `BEGIN`, `COMMIT`, `ROLLBACK` y por qué `release()` va siempre en `finally` (un client sin liberar agota el pool).
- El puerto `TransactionManager` y las dos formas de propagar la transacción (parámetro explícito o `AsyncLocalStorage`); se elige una y se documenta.
- Que `pg` devuelve `BIGINT` como texto y cómo convertirlo sin perder precisión.
- Migraciones SQL versionadas y reproducibles; pruebas contra un PostgreSQL real con Testcontainers.
- Leer un plan de ejecución con `EXPLAIN` y ver el efecto de un índice.

**Listo cuando:** los tests crean una base limpia desde cero, y un client sin liberar agota el pool de forma reproducible y corregida.

### Fase 3 — Idempotencia y concurrencia
**Se hace:** tabla y flujo de idempotencia; hash del request; `version` y concurrencia optimista; un caso de `FOR UPDATE`; auditoría; tests de concurrencia; experimento de aislamiento; política de expiración.

**Se aprende:**

- Niveles de aislamiento (`READ COMMITTED`, `REPEATABLE READ`, `SERIALIZABLE`) y las anomalías que cada uno permite, reproducidas con dos sesiones.
- MVCC: cómo PostgreSQL deja leer sin bloquear y qué bloquea de verdad una escritura.
- `UNIQUE` como árbitro final de la unicidad, no la memoria de la aplicación.
- Concurrencia optimista (`version`) frente a pesimista (`SELECT … FOR UPDATE`): cuándo conviene cada una.
- De dónde nace una clave de idempotencia (la genera quien repite), por qué se acota por cliente y operación, y el mecanismo paso a paso (sección 11.4).
- Semántica de la idempotencia: misma clave y mismo payload, misma clave y otro payload, y solicitudes concurrentes.
- Escribir pruebas de concurrencia reproducibles (N peticiones simultáneas).

**Listo cuando:** 20 requests con la misma clave crean un solo pago, la misma clave con otro payload se rechaza, y la idempotencia sobrevive un reinicio.

### Fase 4 — Stripe en modo test
**Se hace:** acceso a Stripe test; ADR de resultados inciertos; autenticación y ownership; `StripePaymentGateway`; flujo síncrono con `CREATION_PENDING`; página con Payment Element; confirmación, 3D Secure, captura y cancelación; OpenAPI.

**Se aprende:**

- Timeouts y cancelación de I/O (`AbortSignal`), y por qué un timeout es un resultado incierto y no un fallo.
- Mapear errores de un proveedor externo a resultados de dominio (éxito, rechazo, incierto, recuperable), sin que el SDK escape del adaptador.
- Claves de idempotencia hacia el proveedor: estables y derivadas del pago, no aleatorias por intento.
- Por qué no se llama a un servicio externo dentro de una transacción SQL.
- Manejo de secretos y configuración: variables de entorno, nada en el repositorio ni en logs.
- Autenticación de clientes y ownership (404 en lugar de 403 para no revelar existencia).
- Qué cambia al usar Payment Element: los datos de tarjeta nunca llegan al backend.

**Listo cuando:** funcionan aprobación, rechazo, 3D Secure y captura; un timeout con Stripe ya procesado deja `UNKNOWN`; ninguna llamada a Stripe ocurre dentro de una transacción SQL; un cliente no accede a pagos ajenos.

### Fase 5 — Webhooks e Inbox
**Se hace:** ADR de inbox y outbox; body crudo y firma; tabla y endpoint; procesamiento por tipo de evento; manejo de eventos fuera de orden; pruebas con Stripe CLI.

**Se aprende:**

- `Buffer` frente a `string` y por qué el JSON re-serializado rompe una firma.
- Los streams del request y cómo conservar el body crudo en NestJS.
- HMAC-SHA256, la tolerancia de tiempo de la firma y la comparación en tiempo constante.
- El patrón Inbox: deduplicar con `UNIQUE` más `INSERT … ON CONFLICT DO NOTHING`, y responder 2xx solo después de persistir.
- Eventos fuera de orden: el estado nunca retrocede, y un evento obsoleto se registra como ignorado.

**Listo cuando:** un duplicado se guarda y aplica una vez, una firma alterada se rechaza, un evento viejo no retrocede el estado, y un fallo al persistir no devuelve 2xx.

### Fase 6 — Outbox, RabbitMQ y workers
**Se hace:** RabbitMQ en Compose y topología; tabla de outbox y escritura transaccional; relay; sobre de mensaje; consumidor con `processed_messages`; reintentos, backoff, jitter y DLQ; webhook a inbox más outbox; creación de pago asíncrona; entrypoints y apagado ordenado; tests de fallo; experimento de prefetch.

**Se aprende:**

- *Application context* de NestJS frente a una aplicación HTTP, y lo que implica (sección 7.1): sin `/health`, un pool por proceso, el proceso se mantiene vivo por su bucle o su consumidor.
- Señales (`SIGTERM`, `SIGINT`), `enableShutdownHooks` y el apagado ordenado: dejar de consumir, terminar el mensaje en curso, cerrar el pool.
- Errores no manejados (`unhandledRejection`, `uncaughtException`) y qué debe hacer un proceso de larga vida ante ellos.
- Conexiones totales a PostgreSQL como suma de los pools de todos los procesos.
- RabbitMQ: exchanges, colas, routing keys, durabilidad, publisher confirms, ACK manual y DLQ.
- Prefetch y backpressure: cómo se controla cuánto trabajo toma un consumidor.
- `FOR UPDATE SKIP LOCKED` para que varias instancias no reclamen la misma fila.
- Entrega at-least-once: por qué se duplican los mensajes y cómo `processed_messages` lo neutraliza; reintentos con backoff y jitter.
- I/O frente a CPU, y `worker_threads` como experimento opcional.

**Listo cuando:** al matar relay o worker antes y después de confirmar no se pierden eventos ni se duplican efectos, y dos relays o dos workers no producen efectos dobles.

### Fase 7 — Ledger y reembolsos
**Se hace:** ADR del plan de cuentas; tablas e inmutabilidad; asiento de captura en la misma transacción que el estado; reembolsos con idempotencia y límite; ejecución por worker; asiento compensatorio; balance de comprobación.

**Se aprende:**

- Partida doble: asientos balanceados por moneda, plan de cuentas y asientos compensatorios en lugar de ediciones.
- Hacer cumplir invariantes en la base con constraints (`CHECK`, `UNIQUE`) y con inmutabilidad (por ejemplo, impedir `UPDATE` y `DELETE`).
- `bigint` frente a `number` y su serialización: `JSON.stringify` no serializa `bigint`.
- Un módulo como único dueño de sus tablas (`ledger`) y comunicación con el resto por eventos.
- Límites bajo concurrencia: reembolsos simultáneos que no pueden exceder lo capturado (bloqueo de la fila del pago).
- Pruebas de propiedades: muchas secuencias aleatorias que deben conservar los invariantes.

**Listo cuando:** cada asiento cuadra por moneda, no se puede modificar uno confirmado, y reembolsos concurrentes no exceden lo capturado.

### Fase 8 — Reconciliación
**Se hace:** ADR; tablas; selección de candidatos con paginación; consultas a Stripe con límite de concurrencia; comparación y clasificación; aplicación idempotente; ejecución como proceso de ejecución única (sección 7.2), lanzada por un planificador externo y protegida contra doble ejecución (bloqueo consultivo de PostgreSQL).

**Se aprende:**

- Procesos de ejecución única y planificadores externos: código de salida, idempotencia y protección contra doble ejecución con un bloqueo consultivo (sección 7.2).
- Concurrencia acotada (un pool de N tareas) en lugar de `Promise.all` sin tope.
- `Promise.allSettled`: que un fallo individual no aborte el lote y se registre.
- Rate limits del proveedor: errores 429, espera y backoff.
- Paginación por cursor e iteradores asíncronos para recorrer muchos candidatos sin cargarlos en memoria.
- Clasificar diferencias y no corregir en silencio lo ambiguo.

**Listo cuando:** con los webhooks apagados, se hace un pago y el job recupera estado y ledger sin duplicarlos, y lo ambiguo queda escalado.

### Fase 9 — Operación
**Se hace:** logs estructurados, trazas y métricas con OpenTelemetry; stack de observabilidad; un panel y una alerta; health y readiness; Dockerfile multi-stage; CI/CD con Trivy; despliegue en modo test; pruebas de carga; fallos provocados; runbooks; ADR de observabilidad y despliegue.

**Se aprende:**

- Observabilidad: qué pregunta responde cada señal (logs, métricas, trazas) y cómo se enlazan con un `correlation_id`.
- Propagar el contexto de traza a través de HTTP, SQL y mensajes AMQP para ver una traza que cruza API y worker.
- Métricas útiles y el problema de la cardinalidad (nunca ids de pago como etiqueta).
- Profiling de CPU, heap snapshots y medición del retraso del event loop, con una fuga de memoria provocada.
- Pruebas de carga con k6 y una línea base de rendimiento.
- Docker multi-stage, ejecución sin privilegios y escaneo de imágenes con Trivy.
- Health frente a readiness, y exponer `/metrics` en procesos que no son HTTP.
- Fallos provocados y runbooks: diagnosticar con evidencia y verificar la recuperación.

**Listo cuando:** se sigue un pago desde el request hasta el ledger, se despliega un cambio sin perder trabajo, y cada fallo provocado se diagnostica con evidencia y se verifica su recuperación.

### Fase 10 — Cuentas y transferencias internas
**Se hace:** ADRs de balance y de concurrencia; dominio y migraciones; API de cuentas; transferencia atómica con idempotencia; tests de concurrencia y de interbloqueo; verificación de consistencia; aceptación final.

**Se aprende:**

- Qué es un *deadlock*, por qué ocurre entre dos transacciones concurrentes y cómo lo detecta PostgreSQL (sección 11.9).
- Bloquear siempre en el mismo orden para eliminar el ciclo.
- Impedir saldo negativo bajo concurrencia validando fondos mientras se mantiene el bloqueo.
- Balance derivado del ledger frente a materializado, y cómo se garantiza su consistencia.
- Validar titularidad y permisos en operaciones entre cuentas.

**Listo cuando:** dos débitos simultáneos no producen saldo negativo, transferencias cruzadas A→B y B→A no se bloquean entre sí, y el balance coincide con el ledger.

## 14. Estrategia de pruebas

**Unitarias:** `Money`, transiciones, reglas de reembolso, invariantes del ledger, validaciones de transferencias, manejo de resultados del gateway.

**Integración:** repositorios contra PostgreSQL real (Testcontainers), migraciones desde una base vacía, constraints y transacciones, inbox y outbox, RabbitMQ y workers, y el adaptador de Stripe con simulaciones controladas.

**Concurrencia:** misma clave dos veces; misma clave con otro payload; dos débitos que superan el saldo; reembolsos concurrentes que superan lo capturado; dos workers con el mismo mensaje; dos relays reclamando eventos; transferencias cruzadas.

**Resiliencia:** caída después de publicar y antes de marcar el outbox; caída después de persistir y antes del ACK; timeout de Stripe con el proveedor ya procesado; webhook duplicado y fuera de orden; caída temporal de PostgreSQL o RabbitMQ; pago cuyo webhook no llegó.

Las pruebas verifican **invariantes y efectos persistidos**, no solo códigos HTTP. Un componente no está terminado porque compile: necesita pruebas de comportamiento y de fallo.

## 15. Calidad y herramientas (objetivo: US$0)

Repositorio público en GitHub; todo en planes gratuitos o en local. El único posible gasto es el hosting de la fase 9: antes de elegirlo, revisar su precio, fijar un tope y confirmar cómo apagarlo.

| Desde la fase | Práctica y herramienta | Lista cuando |
|---|---|---|
| 0 | Ramas cortas y PR con plantilla y autorrevisión | Todo cambio entra por PR |
| 0 | Oxlint, Prettier y verificación de tipos | Un error detiene el CI |
| 0 | GitHub Actions: lint, tipos, tests y build | `main` exige los checks en verde |
| 0 | Secret scanning con push protection | Está activo **antes** de tener claves |
| 1 | SonarQube Cloud y SonarQube for IDE | El quality gate se revisa en cada PR |
| 1 | Dependabot y CodeQL | Cada alerta se corrige o se justifica |
| 1 | ADRs cortos | Cada uno dice contexto, opciones, decisión, consecuencias y riesgos |
| 2 | Testcontainers y migraciones en CI | Los tests crean una base limpia desde cero |
| 4 | Contrato OpenAPI | La documentación coincide con los endpoints |
| 9 | Trivy sobre la imagen | El CI falla ante hallazgos críticos con corrección |
| 9 | OpenTelemetry, Prometheus, Tempo, Loki y Grafana | Se ven métricas, trazas y logs de un pago |
| 9 | k6 en local | Se guarda el resultado base y se compara tras cada ajuste |

Reglas:

- **Cada herramienta entra en su fase**, con máximo una sesión de configuración inicial. Si no queda, se anota como pendiente con fecha. **La protección de secretos no se pospone.**
- **Cobertura:** sirve para encontrar código sin probar, no como prueba de que funciona. No se escriben tests vacíos para subir el número.
- **CI en verde de verdad:** no se desactivan reglas, no se omiten tests y no se usa `any` para pasar; toda excepción lleva justificación escrita.

## 16. Decisiones de arquitectura (ADR)

| # | ADR | Fase |
|---|---|---|
| 1 | Tooling base de NestJS: sistema de módulos, ejecutor de tests (mantener Jest o cambiarlo) y compilador (la metadata de decoradores exige `tsc` o SWC; `esbuild` no la emite) | 0 |
| 2 | Modular monolith y límites de módulos | 1 |
| 3 | Representación monetaria y precisión por moneda | 1 |
| 4 | Estrategia de migraciones (herramienta o scripts propios; ubicación) | 2 |
| 5 | Estrategia de idempotencia HTTP | 3 |
| 6 | Estrategia de concurrencia por caso (optimista, `FOR UPDATE`, aislamiento) | 3 |
| 7 | Resultados inciertos de Stripe y flujo de creación síncrono frente a asíncrono | 4 |
| 8 | Inbox y outbox: tablas, relación y alternativa de "inbox como cola" | 5 |
| 9 | Reclamación concurrente del outbox y semántica de ACK, retries y DLQ | 6 |
| 10 | Ledger y plan de cuentas simplificado | 7 |
| 11 | Estrategia de reconciliación | 8 |
| 12 | Observabilidad y despliegue | 9 |
| 13 | Balance derivado del ledger o materializado | 10 |
| 14 | Concurrencia para transferencias (orden de bloqueo) | 10 |

Cada ADR incluye contexto, opciones consideradas, decisión, consecuencias y riesgos.

## 17. Criterios de finalización

El proyecto está listo como pieza de portfolio cuando se demuestra que:

- Un pago de prueba se crea, completa, captura y reembolsa.
- Un timeout de Stripe no produce una falsa conclusión de fallo.
- Las claves de idempotencia evitan efectos duplicados.
- Los webhooks se verifican, deduplican y toleran desorden.
- El outbox no pierde eventos ante reinicios.
- Los workers toleran entregas duplicadas.
- El ledger cuadra por moneda y no se modifica destructivamente.
- Los reembolsos concurrentes no superan lo capturado.
- Las transferencias internas no producen saldos negativos bajo concurrencia.
- La reconciliación detecta y trata operaciones inconsistentes.
- Las pruebas automatizadas verifican escenarios de fallo.
- Logs, métricas y trazas permiten seguir una operación de extremo a extremo.
- El entorno se levanta desde cero siguiendo la documentación.
- El CI ejecuta lint, tipos, tests y build.
- Hay README, diagramas, ADRs y runbooks.

## 18. Reglas para mantener el alcance bajo control

- No implementar un frontend completo: basta una página mínima para Payment Element.
- No usar dinero real ni almacenar datos de tarjeta.
- No implementar conversión de divisas.
- No introducir microservicios sin justificación; no usar Kubernetes: Docker Compose basta al principio.
- No instalar todo el stack de observabilidad antes de la fase 9.
- No crear abstracciones genéricas antes de tener dos casos concretos que las justifiquen.
- No implementar todos los patrones a la vez: se introducen cuando el flujo los necesita.
- No crear módulos ni carpetas vacías por adelantado.
- Mantener una sola plataforma coherente, no dos proyectos duplicados.
