/**
 * Puerto para generar identificadores. El id lo crea la aplicación, no la base
 * de datos, de modo que existe antes del INSERT (claves estables hacia el
 * proveedor y correlación). Los tests usan un generador determinista.
 */
export interface IdGenerator<TId extends string = string> {
  next(): TId;
}
