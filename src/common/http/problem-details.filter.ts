import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  Logger,
} from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { inspect } from 'node:util';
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

/** Único punto que traduce errores a respuestas HTTP (RFC 9457). */
@Catch()
export class ProblemDetailsFilter implements ExceptionFilter {
  private readonly logger = new Logger(ProblemDetailsFilter.name);

  constructor(private readonly httpAdapterHost: HttpAdapterHost) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const { httpAdapter } = this.httpAdapterHost;
    const context = host.switchToHttp();
    const request: unknown = context.getRequest();
    const response: unknown = context.getResponse();

    const problem = this.toProblem(
      exception,
      String(httpAdapter.getRequestUrl(request)),
    );
    if (problem.status >= SERVER_ERROR_MIN_STATUS) {
      this.logger.error(
        `${problem.status} ${problem.instance}`,
        inspect(this.originalCause(exception)),
      );
    }

    httpAdapter.setHeader(response, CONTENT_TYPE_HEADER, PROBLEM_CONTENT_TYPE);
    httpAdapter.reply(response, problem, problem.status);
  }

  private toProblem(exception: unknown, instance: string): ProblemDetails {
    if (exception instanceof AppErrorException) {
      return fromAppError(exception.error, instance);
    }
    if (exception instanceof HttpException) {
      return fromHttpException(exception, instance);
    }
    return fromAppError(
      new UnexpectedError(undefined, { cause: exception }),
      instance,
    );
  }

  private originalCause(exception: unknown): unknown {
    return exception instanceof AppErrorException
      ? (exception.error.cause ?? exception)
      : exception;
  }
}
