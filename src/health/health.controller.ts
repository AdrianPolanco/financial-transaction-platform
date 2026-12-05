import { Controller, Get } from '@nestjs/common';
import { HealthCheck, HealthCheckService } from '@nestjs/terminus';
import { DEFAULT_API_VERSION } from '../configure.app.js';

@Controller({ path: 'health', version: DEFAULT_API_VERSION })
export class HealthController {
  constructor(private readonly health: HealthCheckService) {}

  @Get('/live')
  @HealthCheck()
  ready() {
    return this.health.check([]);
  }
}
