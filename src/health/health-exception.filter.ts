import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
} from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';

/**
 * Los probes de salud responden con el desglose de Terminus
 * (`status`, `info`, `error`, `details`), no con Problem Details. Este filtro,
 * aplicado solo a `HealthController`, devuelve el cuerpo tal como lo lanza
 * Terminus; el filtro global sigue encargándose del resto de la API.
 */
@Catch(HttpException)
export class HealthExceptionFilter implements ExceptionFilter<HttpException> {
  constructor(private readonly httpAdapterHost: HttpAdapterHost) {}

  catch(exception: HttpException, host: ArgumentsHost): void {
    const { httpAdapter } = this.httpAdapterHost;
    const response: unknown = host.switchToHttp().getResponse();

    httpAdapter.reply(response, exception.getResponse(), exception.getStatus());
  }
}
