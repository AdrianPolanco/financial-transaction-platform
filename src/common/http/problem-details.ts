import { HttpException, HttpStatus } from '@nestjs/common';
import {
  type AppError,
  type FieldIssue,
  ErrorKind,
  UNEXPECTED_ERROR_MESSAGE,
  ValidationError,
} from '../errors/app-error.js';
import { ERROR_STATUS } from './error-status.map.js';

export const PROBLEM_CONTENT_TYPE = 'application/problem+json';
/** Desde este estado, el detalle se oculta y el error se registra. */
export const SERVER_ERROR_MIN_STATUS = 500;

const PROBLEM_TYPE_PREFIX = 'urn:problem-type:';
const ABOUT_BLANK = 'about:blank';
const HTTP_ERROR_CODE_PREFIX = 'HTTP_';
const MESSAGE_SEPARATOR = '; ';

const ERROR_TITLE: Readonly<Record<ErrorKind, string>> = {
  [ErrorKind.Validation]: 'Validation failed',
  [ErrorKind.Unauthorized]: 'Authentication required',
  [ErrorKind.Forbidden]: 'Access denied',
  [ErrorKind.NotFound]: 'Resource not found',
  [ErrorKind.Conflict]: 'Conflict with the current state',
  [ErrorKind.BusinessRule]: 'Business rule violated',
  [ErrorKind.Unexpected]: 'Internal server error',
};

/** Cuerpo de error según RFC 9457; `code` y `errors` son extensiones. */
export interface ProblemDetails {
  readonly type: string;
  readonly title: string;
  readonly status: number;
  readonly detail?: string;
  readonly instance: string;
  readonly code: string;
  readonly errors?: readonly FieldIssue[];
}

export function fromAppError(
  error: AppError,
  instance: string,
): ProblemDetails {
  const status = ERROR_STATUS[error.kind];
  const base = {
    type: `${PROBLEM_TYPE_PREFIX}${error.kind}`,
    title: ERROR_TITLE[error.kind],
    status,
    // Lo inesperado nunca expone su mensaje: puede contener detalles internos.
    detail:
      error.kind === ErrorKind.Unexpected
        ? UNEXPECTED_ERROR_MESSAGE
        : error.message,
    instance,
    code: error.code,
  };
  return error instanceof ValidationError
    ? { ...base, errors: error.issues }
    : base;
}

/** Excepciones de Nest (pipes, guards, body parser, ruta inexistente…). */
export function fromHttpException(
  exception: HttpException,
  instance: string,
): ProblemDetails {
  const status = exception.getStatus();
  const isServerError = status >= SERVER_ERROR_MIN_STATUS;
  const detail = isServerError
    ? UNEXPECTED_ERROR_MESSAGE
    : extractMessage(exception.getResponse());
  return {
    type: ABOUT_BLANK,
    title: httpStatusTitle(status),
    status,
    ...(detail === undefined ? {} : { detail }),
    instance,
    code: `${HTTP_ERROR_CODE_PREFIX}${status}`,
  };
}

function extractMessage(body: string | object): string | undefined {
  if (typeof body === 'string') {
    return body;
  }
  if (!('message' in body)) {
    return undefined;
  }
  const { message } = body;
  if (typeof message === 'string') {
    return message;
  }
  if (Array.isArray(message)) {
    return message
      .filter((item): item is string => typeof item === 'string')
      .join(MESSAGE_SEPARATOR);
  }
  return undefined;
}

/** `NOT_FOUND` -> `Not Found`. */
function httpStatusTitle(status: number): string {
  const name: string | undefined = HttpStatus[status];
  if (name === undefined) {
    return `HTTP ${status}`;
  }
  return name
    .split('_')
    .map((word) => word.charAt(0) + word.slice(1).toLowerCase())
    .join(' ');
}
