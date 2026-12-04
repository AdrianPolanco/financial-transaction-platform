## Qué cambia y por qué

<!-- Una o dos frases. Indica la fase del documento de arquitectura y enlaza el ticket si existe. -->

## Cómo lo probé

<!-- Tests que agregué o ejecuté, y qué comprobé a mano. Si no hay tests, explica por qué. -->

## Autorrevisión

Leí mi propio diff en GitHub antes de integrar.

- [ ] `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm test`, `npm run test:e2e` y `npm run build` pasan en local
- [ ] Hay un test que falla sin este cambio (o explico por qué no aplica)
- [ ] No hay secretos, claves, certificados, `.env`, datos reales ni información de un empleador
- [ ] No se registran secretos, tokens ni datos sensibles en logs
- [ ] Se respetan las reglas de dependencia entre capas y módulos (`docs/architecture/arquitectura.md`, sección 10.4)
- [ ] Actualicé el README o `AGENTS.md` si cambió un comando, el stack o un invariante
- [ ] Si agregué una dependencia o tomé una decisión de arquitectura, dejé escrita la razón (ADR o esta descripción)

## Solo si aplica

<!-- Borra las líneas que no correspondan a este cambio. -->

- [ ] **Dinero:** montos como enteros en unidades menores (`bigint`), sin `float`, sin operar entre monedas
- [ ] **Estados:** las transiciones inválidas se rechazan; un resultado incierto del proveedor no se trata como fallo
- [ ] **Concurrencia y transacciones:** un solo client por transacción, siempre liberado; ninguna llamada externa dentro de la transacción
- [ ] **Idempotencia:** clave estable por cliente y operación, con `UNIQUE` en la base
- [ ] **Webhooks:** firma verificada sobre el body crudo; tolera duplicados y eventos fuera de orden
- [ ] **Mensajes y reintentos:** el outbox se escribe en la misma transacción que el estado; el consumidor tolera duplicados y hace ack después de persistir
- [ ] **Ledger:** los asientos cuadran por moneda y no se modifican; las correcciones son asientos compensatorios
- [ ] **Seguridad:** las rutas protegidas validan autenticación y ownership
- [ ] **Base de datos:** la migración corre desde una base vacía

## Notas para mí en el futuro

<!-- Qué falló, por qué y cómo se resolvió (para `docs/bitacora/`). Borra esta sección si no hubo hallazgos. -->
