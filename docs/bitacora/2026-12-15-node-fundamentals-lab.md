# 2026-12-15: ¿Que pasa al intentar devolver un BigInt?

## Hipotesis

Por defecto, serializa a tipo string en el response body.

## Realidad

Ocurre un TypeError diciendo que no se sabe como serializar un BigInt

## Estudio

El error ocurre porque Javascript por defecto no sabe como serializar un BigInt, la solucion mas ingenua es convertirlo a numeros usando Number(), pero eso podria llevar a perdida de precision especialmente si el numero es muy grande o tiene muchos decimales. Por eso, la opcion recomendada es pasarlo a string sobreescribiendo el prototype de BigInt, ejemplo:

`BigInt.prototype.toJSON = function () { return this.toString(); }; `

Con eso, `JSON.stringify()` ya sabra que debe pasar el bigint a string.