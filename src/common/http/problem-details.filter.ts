import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  Logger,
} from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { inspect } from 'node:util';
import { UuidV7IdGenerator } from '../../shared-kernel/infrastructure/adapters/uuid-v7-id-generator.adapter.js';
import { UnexpectedError } from '../errors/app-error.js';
import { AppErrorException } from './app-error.exception.js';
import {
  PROBLEM_CONTENT_TYPE,
  SERVER_ERROR_MIN_STATUS,
  type ProblemDetails,
  fromAppError,
  fromHttpException,
} from './problem-details.js';

const CONTENT_TYPE_HEADER = 'Content-Type';
export const REQUEST_ID_HEADER = 'X-Request-Id';

/** Único punto que traduce errores a respuestas HTTP (RFC 9457). */
@Catch()
export class ProblemDetailsFilter implements ExceptionFilter {
  private readonly logger = new Logger(ProblemDetailsFilter.name);
  // Siempre se genera aquí: un id que mande el cliente no es de fiar para correlacionar logs.
  private readonly requestIds = new UuidV7IdGenerator();

  constructor(private readonly httpAdapterHost: HttpAdapterHost) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const { httpAdapter } = this.httpAdapterHost;
    const context = host.switchToHttp();
    const request: unknown = context.getRequest();
    const response: unknown = context.getResponse();

    const problem = this.toProblem(
      exception,
      String(httpAdapter.getRequestUrl(request)),
      this.requestIds.next(),
    );
    if (problem.status >= SERVER_ERROR_MIN_STATUS) {
      this.logger.error(
        `${problem.status} ${problem.instance} requestId=${problem.requestId}`,
        inspect(this.originalCause(exception)),
      );
    }

    httpAdapter.setHeader(response, CONTENT_TYPE_HEADER, PROBLEM_CONTENT_TYPE);
    httpAdapter.setHeader(response, REQUEST_ID_HEADER, problem.requestId);
    httpAdapter.reply(response, problem, problem.status);
  }

  private toProblem(
    exception: unknown,
    instance: string,
    requestId: string,
  ): ProblemDetails {
    if (exception instanceof AppErrorException) {
      return fromAppError(exception.error, instance, requestId);
    }
    if (exception instanceof HttpException) {
      return fromHttpException(exception, instance, requestId);
    }
    return fromAppError(
      new UnexpectedError(undefined, { cause: exception }),
      instance,
      requestId,
    );
  }

  private originalCause(exception: unknown): unknown {
    return exception instanceof AppErrorException
      ? (exception.error.cause ?? exception)
      : exception;
  }
}
