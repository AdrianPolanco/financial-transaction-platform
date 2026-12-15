# 2026-12-15: ¿Qué pasa con el error de una promesa a la que nadie hace `await`?

**Fase:** 1 · **Ticket:** Node fundamentals · **PR:**

## 1. Definir

Saber qué le ocurre a un servicio si una operación asíncrona falla y nadie
espera su resultado (por ejemplo, un cobro lanzado sin `await`).

## 2. Mínimo

```js
async function charge() { throw new Error('gateway down'); }
charge(); // sin await ni catch
setTimeout(() => console.log('STILL_ALIVE'), 50);
```

## 3. Romper

**Hipótesis (la del ticket):** el error se pierde en silencio y el programa sigue.

**Resultado (Node v24.22.1):** la hipótesis era falsa. El proceso **muere**:

```
Error: gateway down
    at charge ([eval]:1:...)
Node.js v24.22.1
exit=1          <- 'STILL_ALIVE' nunca se imprime
```

Con `process.on('unhandledRejection', ...)` el proceso sigue vivo (exit 0) y el
handler recibe el error.

## 4. Estudiar (máximo 30 minutos)

Desde Node 15 el modo por defecto ante una `unhandledRejection` es `throw`: se
trata como una excepción no capturada y termina el proceso. Antes (Node ≤ 14)
sí solo avisaba y seguía, de ahí la idea de que "se pierde".

Consecuencia para esta API: una promesa sin `await` dentro de un handler que
falle puede **tumbar todo el servidor**, no solo esa petición. Un `try/catch`
alrededor de la llamada no sirve si no hay `await` dentro del `try`.

Dos defensas: esperar siempre la promesa (`await` dentro de `try/catch`) y la
regla de lint `typescript/no-floating-promises`, que ya está en `.oxlintrc.json`
y hace fallar `npm run lint`. Un handler global de `unhandledRejection` sirve
para registrar el error, pero no debe usarse para seguir como si nada.

## 5. Arreglar con test

Cada caso corre en un proceso Node aparte (una rechazada sin manejar dentro de
Vitest fallaría por otra razón): `test/unit/node-lab/unhandled-rejection.spec.ts`
(`unhandledRejection_NoHandler_CrashesProcessWithExitCode1`,
`unhandledRejection_WithProcessHandler_KeepsRunningAndReportsError`,
`await_InsideTryCatch_HandlesTheErrorWithoutCrashing`).

## 6. Nota

- **Qué falló:** la hipótesis; el error no se pierde, el proceso termina.
- **Por qué:** Node ≥ 15 trata la rechazada sin manejar como excepción fatal.
- **Cómo se resolvió:** `await` + `try/catch`, y `no-floating-promises` en el lint.
