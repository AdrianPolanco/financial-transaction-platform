import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable, map } from 'rxjs';
import { isResult } from '../result/result.js';
import { AppErrorException } from './app-error.exception.js';

/**
 * Permite que un handler devuelva un `Result`: `Ok` responde con su valor
 * (respetando `@HttpCode`) y `Err` se traduce a Problem Details por el filtro.
 * Cualquier otro valor (SSE, streams, handlers sin `Result`) pasa intacto.
 */
@Injectable()
export class ResultInterceptor implements NestInterceptor {
  intercept(
    _context: ExecutionContext,
    next: CallHandler,
  ): Observable<unknown> {
    return next.handle().pipe(
      map((value: unknown) => {
        if (!isResult(value)) {
          return value;
        }
        if (value.isErr()) {
          throw new AppErrorException(value.error);
        }
        return value.value;
      }),
    );
  }
}
