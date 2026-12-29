import { HttpStatus } from '@nestjs/common';
import { ErrorKind } from '../errors/app-error.js';

/** Exhaustivo: agregar un `ErrorKind` sin estado HTTP no compila. */
export const ERROR_STATUS: Readonly<Record<ErrorKind, HttpStatus>> = {
  [ErrorKind.Validation]: HttpStatus.BAD_REQUEST,
  [ErrorKind.Unauthorized]: HttpStatus.UNAUTHORIZED,
  [ErrorKind.Forbidden]: HttpStatus.FORBIDDEN,
  [ErrorKind.NotFound]: HttpStatus.NOT_FOUND,
  [ErrorKind.Conflict]: HttpStatus.CONFLICT,
  [ErrorKind.BusinessRule]: HttpStatus.UNPROCESSABLE_ENTITY,
  [ErrorKind.Unexpected]: HttpStatus.INTERNAL_SERVER_ERROR,
  [ErrorKind.Unavailable]: HttpStatus.SERVICE_UNAVAILABLE,
};
