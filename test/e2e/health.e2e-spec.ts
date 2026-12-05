import { NestNodeApplication, NodeAdapter } from '@nestjs/platform-node';
import { Test } from '@nestjs/testing';
import { AppModule } from '../../src/app.module.js';
import { configureApp } from '../../src/configure.app.js';
import request from 'supertest';

describe('Health endpoints E2E tests', () => {
  let app: NestNodeApplication;

  beforeEach(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication<NestNodeApplication>(
      new NodeAdapter(),
    );
    configureApp(app);
    await app.init();
  });

  it('GET /api/v1/health/live', () => {
    const expectedJsonResponse = {
      status: 'ok',
      info: {},
      error: {},
      details: {},
    };
    return request(app.getHttpServer())
      .get('/api/v1/health/live')
      .expect(200)
      .expect(expectedJsonResponse);
  });

  afterEach(async () => {
    await app.close();
  });
});
