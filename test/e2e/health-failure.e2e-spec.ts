import { ServiceUnavailableException } from '@nestjs/common';
import { NestNodeApplication, NodeAdapter } from '@nestjs/platform-node';
import { Test } from '@nestjs/testing';
import { HealthCheckService } from '@nestjs/terminus';
import request from 'supertest';
import { CommonModule } from '../../src/common/index.js';
import { configureApp } from '../../src/configure.app.js';
import { HealthModule } from '../../src/health/health.module.js';

// Cuerpo que Terminus lanza dentro de ServiceUnavailableException.
const FAILED_HEALTH_RESULT = {
  status: 'error',
  info: { cache: { status: 'up' } },
  error: { database: { status: 'down', message: 'connection refused' } },
  details: {
    cache: { status: 'up' },
    database: { status: 'down', message: 'connection refused' },
  },
};

describe('Health failure E2E tests', () => {
  let app: NestNodeApplication;

  beforeEach(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [CommonModule, HealthModule],
    })
      .overrideProvider(HealthCheckService)
      .useValue({
        check: () => {
          throw new ServiceUnavailableException(FAILED_HEALTH_RESULT);
        },
      })
      .compile();

    app = moduleFixture.createNestApplication<NestNodeApplication>(
      new NodeAdapter(),
    );
    configureApp(app);
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('GET_FailedHealthCheck_KeepsTerminusBreakdown', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/health/live')
      .expect(503)
      .expect('Content-Type', /application\/json/);

    expect(response.body).toEqual(FAILED_HEALTH_RESULT);
  });

  it('GET_UnknownRoute_StillReturnsProblemJson', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/health/nope')
      .expect(404)
      .expect('Content-Type', /application\/problem\+json/);
  });
});
