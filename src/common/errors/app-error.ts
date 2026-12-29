/** Categoría de un error de aplicación; la capa HTTP la traduce a un estado. */
export enum ErrorKind {
  Validation = 'validation',
  Unauthorized = 'unauthorized',
  Forbidden = 'forbidden',
  NotFound = 'not-found',
  Conflict = 'conflict',
  BusinessRule = 'business-rule',
  Unexpected = 'unexpected',
  Unavailable = 'unavailable',
}

/** Códigos estables por defecto; los módulos pueden definir los suyos. */
export const ErrorCode = {
  Validation: 'VALIDATION_ERROR',
  Unauthorized: 'UNAUTHORIZED',
  Forbidden: 'FORBIDDEN',
  NotFound: 'NOT_FOUND',
  Conflict: 'CONFLICT',
  BusinessRule: 'BUSINESS_RULE_VIOLATION',
  Unexpected: 'UNEXPECTED_ERROR',
  Unavailable: 'UNAVAILABLE',
} as const;

export const UNEXPECTED_ERROR_MESSAGE = 'An unexpected error occurred.';
export const VALIDATION_ERROR_MESSAGE = 'The request is not valid.';

/** Un fallo de un campo: `pointer` es un JSON Pointer (RFC 6901) al valor. */
export interface FieldIssue {
  readonly pointer: string;
  readonly message: string;
}

export interface AppErrorOptions {
  /** Sustituye al código por defecto del tipo de error. */
  readonly code?: string;
  /** Error original; se registra en logs pero nunca se envía al cliente. */
  readonly cause?: unknown;
}

/**
 * Base de los errores como valores. No extiende `Error` a propósito: se
 * devuelve dentro de un `Result`, no se lanza.
 */
export abstract class AppError {
  abstract readonly kind: ErrorKind;

  protected constructor(
    readonly code: string,
    readonly message: string,
    readonly cause?: unknown,
  ) {}
}

export class ValidationError extends AppError {
  readonly kind = ErrorKind.Validation;

  constructor(
    readonly issues: readonly FieldIssue[],
    message: string = VALIDATION_ERROR_MESSAGE,
    options: AppErrorOptions = {},
  ) {
    super(options.code ?? ErrorCode.Validation, message, options.cause);
  }
}

export class UnauthorizedError extends AppError {
  readonly kind = ErrorKind.Unauthorized;

  constructor(message: string, options: AppErrorOptions = {}) {
    super(options.code ?? ErrorCode.Unauthorized, message, options.cause);
  }
}

export class ForbiddenError extends AppError {
  readonly kind = ErrorKind.Forbidden;

  constructor(message: string, options: AppErrorOptions = {}) {
    super(options.code ?? ErrorCode.Forbidden, message, options.cause);
  }
}

export class NotFoundError extends AppError {
  readonly kind = ErrorKind.NotFound;

  constructor(message: string, options: AppErrorOptions = {}) {
    super(options.code ?? ErrorCode.NotFound, message, options.cause);
  }
}

/** El estado actual del recurso impide la operación (duplicado, en proceso…). */
export class ConflictError extends AppError {
  readonly kind = ErrorKind.Conflict;

  constructor(message: string, options: AppErrorOptions = {}) {
    super(options.code ?? ErrorCode.Conflict, message, options.cause);
  }
}

/** La petición es válida, pero rompe una regla de negocio. */
export class BusinessRuleError extends AppError {
  readonly kind = ErrorKind.BusinessRule;

  constructor(message: string, options: AppErrorOptions = {}) {
    super(options.code ?? ErrorCode.BusinessRule, message, options.cause);
  }
}

/** Fallo inesperado; el mensaje nunca llega al cliente. */
export class UnexpectedError extends AppError {
  readonly kind = ErrorKind.Unexpected;

  constructor(
    message: string = UNEXPECTED_ERROR_MESSAGE,
    options: AppErrorOptions = {},
  ) {
    super(options.code ?? ErrorCode.Unexpected, message, options.cause);
  }
}

export class UnavailableError extends AppError {
  readonly kind = ErrorKind.Unavailable;

  constructor(message: string, options: AppErrorOptions = {}) {
    super(options.code ?? ErrorCode.Unavailable, message, options.cause);
  }
}
