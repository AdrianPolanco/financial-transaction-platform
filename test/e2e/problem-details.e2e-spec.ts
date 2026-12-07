import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { NestNodeApplication, NodeAdapter } from '@nestjs/platform-node';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { z } from 'zod';
import {
  type Result,
  BusinessRuleError,
  CommonModule,
  ConflictError,
  NotFoundError,
  err,
  ok,
} from '../../src/common/index.js';
import { configureApp } from '../../src/configure.app.js';

const PROBLEM_JSON = /application\/problem\+json/;
const SECRET = 'db password=hunter2';

const problemSchema = z.object({
  errors: z.array(z.object({ pointer: z.string() })).optional(),
});

const createSchema = z.object({
  amount: z.number().int().positive(),
  items: z.array(z.object({ sku: z.string().min(1) })).min(1),
});

// Controller solo de prueba: no existe en producción.
@Controller('probe')
class ProbeController {
  @Post()
  create(
    @Body({ schema: createSchema }) body: z.infer<typeof createSchema>,
  ): Result<{ amount: number }, never> {
    return ok({ amount: body.amount });
  }

  @Post('accepted')
  @HttpCode(202)
  accepted(): Result<{ queued: boolean }, never> {
    return ok({ queued: true });
  }

  @Get('not-found')
  notFound(): Result<never, NotFoundError> {
    return err(new NotFoundError('Payment 7 was not found'));
  }

  @Get('conflict')
  conflict(): Result<never, ConflictError> {
    return err(
      new ConflictError('Request in progress', { code: 'IN_PROGRESS' }),
    );
  }

  @Get('rule')
  rule(): Result<never, BusinessRuleError> {
    return err(new BusinessRuleError('Refund exceeds captured amount'));
  }

  @Get('boom')
  boom(): never {
    throw new Error(SECRET);
  }
}

describe('Problem Details E2E tests', () => {
  let app: NestNodeApplication;

  beforeEach(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [CommonModule],
      controllers: [ProbeController],
    }).compile();

    app = moduleFixture.createNestApplication<NestNodeApplication>(
      new NodeAdapter(),
    );
    configureApp(app);
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('POST_ValidBody_ReturnsOkValueWith201', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/probe')
      .send({ amount: 5, items: [{ sku: 'a' }] })
      .expect(201);

    expect(response.body).toEqual({ amount: 5 });
  });

  it('POST_OkResultWithHttpCode_RespectsStatus', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/probe/accepted')
      .expect(202)
      .expect({ queued: true });
  });

  it('POST_InvalidBody_Returns400WithFieldErrors', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/probe')
      .send({ amount: -1, items: [{ sku: '' }] })
      .expect(400)
      .expect('Content-Type', PROBLEM_JSON);

    expect(response.body).toMatchObject({
      type: 'urn:problem-type:validation',
      title: 'Validation failed',
      status: 400,
      instance: '/api/v1/probe',
      code: 'VALIDATION_ERROR',
    });
    const body = problemSchema.parse(response.body);
    expect(body.errors?.map((issue) => issue.pointer).toSorted()).toEqual([
      '/amount',
      '/items/0/sku',
    ]);
  });

  it('GET_ErrNotFound_Returns404', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/probe/not-found')
      .expect(404)
      .expect('Content-Type', PROBLEM_JSON);

    expect(response.body).toMatchObject({
      type: 'urn:problem-type:not-found',
      status: 404,
      detail: 'Payment 7 was not found',
      code: 'NOT_FOUND',
    });
  });

  it('GET_ErrConflict_Returns409WithCustomCode', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/probe/conflict')
      .expect(409)
      .expect('Content-Type', PROBLEM_JSON);

    expect(response.body).toMatchObject({ status: 409, code: 'IN_PROGRESS' });
  });

  it('GET_ErrBusinessRule_Returns422', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/probe/rule')
      .expect(422)
      .expect('Content-Type', PROBLEM_JSON);

    expect(response.body).toMatchObject({
      status: 422,
      code: 'BUSINESS_RULE_VIOLATION',
    });
  });

  it('GET_UnknownException_Returns500WithoutInternals', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/probe/boom')
      .expect(500)
      .expect('Content-Type', PROBLEM_JSON);

    expect(response.body).toMatchObject({
      status: 500,
      detail: 'An unexpected error occurred.',
    });
    expect(JSON.stringify(response.body)).not.toContain('hunter2');
  });

  it('GET_UnknownRoute_Returns404ProblemJson', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/does-not-exist')
      .expect(404)
      .expect('Content-Type', PROBLEM_JSON);

    expect(response.body).toMatchObject({
      type: 'about:blank',
      title: 'Not Found',
      status: 404,
      code: 'HTTP_404',
    });
  });

  it('POST_MalformedJson_Returns400ProblemJson', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/probe')
      .set('Content-Type', 'application/json')
      .send('{"amount":')
      .expect(400)
      .expect('Content-Type', PROBLEM_JSON);

    expect(response.body).toMatchObject({ status: 400, code: 'HTTP_400' });
  });
});
