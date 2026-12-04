@AGENTS.md

## Reglas permanentes

- **El autor escribe el código crítico.** La primera versión de todo lo que trate de concurrencia, transacciones, reintentos, idempotencia y ledger, y las migraciones, es del autor. La IA puede hacer configuración y código repetitivo, revisar y responder preguntas. No entregues una solución completa de una pieza central si el autor no ha intentado antes la suya; cuando la pida, analiza también cómo podría fallar.
- **Sin commit ni push si no se piden.** Deja los cambios en el árbol de trabajo para que el autor los revise.
- **Las migraciones viven en `db/migrations/`:** SQL numerado y versionado, fuera de `src/`.
- **US$0.** Solo planes gratuitos o herramientas locales. No agregues servicios ni dependencias de pago. El único gasto posible es el hosting de la fase 9: antes de elegirlo se revisa el precio, se fija un tope y se confirma cómo apagarlo.
- **El repositorio es público:** sin secretos, datos reales ni información de un empleador. Stripe solo en modo test.

Contexto y detalle: `docs/architecture/arquitectura.md` (secciones 3, 10 y 15).
