import { Controller, Get, UseFilters } from '@nestjs/common';
import { HealthCheck, HealthCheckService } from '@nestjs/terminus';
import { DEFAULT_API_VERSION } from '../configure.app.js';
import { HealthExceptionFilter } from './health-exception.filter.js';

@Controller({ path: 'health', version: DEFAULT_API_VERSION })
@UseFilters(HealthExceptionFilter)
export class HealthController {
  constructor(private readonly health: HealthCheckService) {}

  @Get('/live')
  @HealthCheck()
  ready() {
    return this.health.check([]);
  }
}
