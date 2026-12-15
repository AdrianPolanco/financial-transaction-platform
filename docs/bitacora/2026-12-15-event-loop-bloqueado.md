# 2026-12-15: ¿Qué le pasa a `/health` si un handler bloquea el event loop?

**Fase:** 1 · **Ticket:** Node fundamentals · **PR:**

## 1. Definir

Ver con números que un bucle síncrono largo deja sin respuesta a todo el
servidor, incluido el health check.

## 2. Mínimo

Un endpoint de prueba (solo en el test) con un `while (Date.now() < fin) {}` de
600 ms, y uno que espera 600 ms con `setTimeout`. Se mide `/api/v1/health/live`
desde **otro proceso** (si el cliente fuera el mismo proceso, el bucle también
lo congelaría y no mediría nada).

## 3. Romper

**Hipótesis:** mientras corre el bucle, `/health` no responde hasta que acabe.

**Resultado:** `/health` pedido 100 ms después de empezar cada operación lenta:

| Operación lenta | `/health` en reposo | `/health` durante |
|---|---|---|
| bucle síncrono 600 ms | ~90 ms (primera petición, en frío) | **~494 ms** |
| `await` de 600 ms | ~54 ms | **~2.7 ms** |
    
## 4. Estudiar (máximo 30 minutos)

Node ejecuta el JavaScript en un solo hilo. El event loop atiende un callback
a la vez: mientras el bucle síncrono corre, nada más se ejecuta, ni siquiera
aceptar la conexión de `/health`. Los 494 ms son esos 600 ms menos los ~100 ms
que ya habían pasado. Un `await` sobre I/O o un timer, en cambio, libera el
hilo y el servidor sigue atendiendo.

Para el proyecto: en producción un orquestador marcaría el servicio como
caído y lo reiniciaría por no contestar a `/health`, aunque el proceso esté
sano. Hay que evitar trabajo CPU largo y síncrono en los handlers (parseos
gigantes, criptografía síncrona, bucles sobre listas grandes); si es
inevitable, va a un worker thread.

**Tiempo:** n/d (resumen preparado por la IA).

## 5. Arreglar con test

`test/e2e/event-loop-blocking.e2e-spec.ts`
(`health_WhileSyncLoopBlocksTheLoop_WaitsForTheLoopToFinish`,
`health_WhileAsyncWaitIsPending_RespondsImmediately`). Las aserciones usan
márgenes anchos (≥ 60 % del bloqueo, < 50 %) para no ser frágiles; pasó 3 de 3
veces seguidas.

## 6. Nota

- **Qué falló:** `/health` quedó esperando mientras un handler ocupaba el hilo.
- **Por qué:** JavaScript ejecuta en un solo hilo y el bucle síncrono no cede el event loop.
- **Cómo se resolvió:** no hay arreglo en el código; la regla es no bloquear el loop (`await`, o worker threads para CPU).
