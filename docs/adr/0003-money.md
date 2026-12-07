# ADR-003: Money

- **Estado:** Aceptado
- **Fecha:** 2026-12-07
- **Fase:** 1 (F1.2)
- **Evidencia:** `src/shared-kernel/money.shared.ts`

## Contexto

Se necesita una manera para representar el dinero en los distintos tipos de transacciones que permitira el sistema. Para eso, se crearan los siguientes tipos:

### Currency

`Currency` sera un value object compuesto de:

- `code`: Un campo de tipo `string` usado para identificar el tipo de divisa, ej: `USD`, `EUR`, `DOP`, etc.
- `exponent`: Un campo tipo `number` utilizado para identificar el exponente de una divisa, ej: `2` o `3`.

### Money

`Money` sera un value object que se compondra de:

- `amount`: Un campo de tipo `BIGINT` para representar el dinero
- `currency`: Un campo de tipo `Currency` para representar la divisa.

Con estos datos, sabremos cuanto dinero tiene una transacción sin acumular errores decimales. Ej:

Si un `Money` tiene un `amount` de `13857454`, una `currency` con `USD` como `code` y `2` como `exponent`, ya sabremos que el valor de la transacción es de `138574.54 USD` gracias al `exponent` de `Currency`.

## Opciones consideradas

### Money con amount de tipo number

La opción más obvia, pero decartada ya que al utilizar coma flotante binaria, no puede representar 0.1 exactamente y eso podría llevar a una acumulación de errores y a un eventual descuadre.

Otra razón es que para potenciales sumas de números muy grandes, podría quedarse corto, el límite de `number` es `9007199254740991`, para una transacción individual sobraría, pero no necesariamente para la suma de todas las transacciones del sistema en una moneda especifica.

## Detalles a considerar

- Se utilizará el tipo `BIGINT` de PostgreSQL para representar el `amount` de `Money`, sin embargo, PostgreSQL devuelve los `BIGINT` como textos, por lo que se tendrá que convertir el texto a BigInt() en memoria al recuperarse desde PostgreSQL.
- La serialización a JSON podría fallar al intentar representar `BIGINT`, por tanto, tras finalizar las operaciones matemáticas, se procederá a convertir nuevamente `amount` a `string`.