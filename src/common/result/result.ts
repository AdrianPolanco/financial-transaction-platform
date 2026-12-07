import type { AppError } from '../errors/app-error.js';

export class Ok<T, E extends AppError> {
  readonly ok = true as const;

  constructor(readonly value: T) {}

  isOk(): this is Ok<T, E> {
    return true;
  }

  isErr(): this is Err<T, E> {
    return false;
  }

  map<U>(fn: (value: T) => U): Result<U, E> {
    return new Ok<U, E>(fn(this.value));
  }

  mapErr<F extends AppError>(_fn: (error: E) => F): Result<T, F> {
    return new Ok<T, F>(this.value);
  }

  andThen<U, F extends AppError>(
    fn: (value: T) => Result<U, F>,
  ): Result<U, E | F> {
    return fn(this.value);
  }

  match<R>(handlers: { ok: (value: T) => R; err: (error: E) => R }): R {
    return handlers.ok(this.value);
  }

  unwrapOr(_fallback: T): T {
    return this.value;
  }
}

export class Err<T, E extends AppError> {
  readonly ok = false as const;

  constructor(readonly error: E) {}

  isOk(): this is Ok<T, E> {
    return false;
  }

  isErr(): this is Err<T, E> {
    return true;
  }

  map<U>(_fn: (value: T) => U): Result<U, E> {
    return new Err<U, E>(this.error);
  }

  mapErr<F extends AppError>(fn: (error: E) => F): Result<T, F> {
    return new Err<T, F>(fn(this.error));
  }

  andThen<U, F extends AppError>(
    _fn: (value: T) => Result<U, F>,
  ): Result<U, E | F> {
    return new Err<U, E | F>(this.error);
  }

  match<R>(handlers: { ok: (value: T) => R; err: (error: E) => R }): R {
    return handlers.err(this.error);
  }

  unwrapOr(fallback: T): T {
    return fallback;
  }
}

/** Resultado de una operación que puede fallar con un error de aplicación. */
export type Result<T, E extends AppError = AppError> = Ok<T, E> | Err<T, E>;

export function ok<T, E extends AppError = never>(value: T): Result<T, E> {
  return new Ok<T, E>(value);
}

export function err<T = never, E extends AppError = AppError>(
  error: E,
): Result<T, E> {
  return new Err<T, E>(error);
}

export function isResult(value: unknown): value is Result<unknown> {
  return value instanceof Ok || value instanceof Err;
}

/** Devuelve los valores si todos son `Ok`; si no, el primer error. */
export function combine<T, E extends AppError>(
  results: readonly Result<T, E>[],
): Result<T[], E> {
  const values: T[] = [];
  for (const result of results) {
    if (result.isErr()) {
      return new Err<T[], E>(result.error);
    }
    values.push(result.value);
  }
  return new Ok<T[], E>(values);
}

/** Envuelve código síncrono que lanza (librerías, SDK) en un `Result`. */
export function fromThrowable<T, E extends AppError>(
  fn: () => T,
  mapError: (cause: unknown) => E,
): Result<T, E> {
  try {
    return new Ok<T, E>(fn());
  } catch (cause) {
    return new Err<T, E>(mapError(cause));
  }
}

/** Envuelve una promesa que puede rechazarse en un `Result`. */
export async function fromPromise<T, E extends AppError>(
  promise: Promise<T>,
  mapError: (cause: unknown) => E,
): Promise<Result<T, E>> {
  try {
    return new Ok<T, E>(await promise);
  } catch (cause) {
    return new Err<T, E>(mapError(cause));
  }
}
