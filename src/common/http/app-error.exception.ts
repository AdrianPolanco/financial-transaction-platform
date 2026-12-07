import type { AppError } from '../errors/app-error.js';

/**
 * Puente entre un `AppError` (valor) y el filtro de excepciones de Nest.
 * Solo lo lanza la capa HTTP (interceptor y pipe); el dominio devuelve `Result`.
 */
export class AppErrorException extends Error {
  constructor(readonly error: AppError) {
    super(error.message);
    this.name = AppErrorException.name;
  }
}
