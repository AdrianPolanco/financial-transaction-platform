import { Controller, Get } from '@nestjs/common';
import { NestNodeApplication, NodeAdapter } from '@nestjs/platform-node';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { z } from 'zod';
import { type Result, CommonModule, err } from '../../src/common/index.js';
import { configureApp } from '../../src/configure.app.js';
import { InvalidPaymentTransitionError } from '../../src/payments/domain/errors/invalid-payment-transition.error.js';
import { PaymentNotFoundError } from '../../src/payments/domain/errors/payment-not-found.error.js';
import { PaymentRejectedError } from '../../src/payments/domain/errors/payment-rejected.error.js';
import { UnsupportedCurrencyError } from '../../src/shared-kernel/domain/errors/currency/unsupported-currency.error.js';

const UUID_V7 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const errorBodySchema = z.object({
  message: z.string(),
  requestId: z.string(),
});
const SECRET = 'db password=hunter2';
const CLIENT_REQUEST_ID = 'client-supplied-id';

// Controller solo de prueba: devuelve cada error de dominio tal cual.
@Controller('probe')
class DomainErrorsProbeController {
  @Get('not-found')
  notFound(): Result<never, PaymentNotFoundError> {
    return err(new PaymentNotFoundError());
  }

  @Get('transition')
  transition(): Result<never, InvalidPaymentTransitionError> {
    return err(new InvalidPaymentTransitionError());
  }

  @Get('rejected')
  rejected(): Result<never, PaymentRejectedError> {
    return err(new PaymentRejectedError('Card declined'));
  }

  @Get('currency')
  currency(): Result<never, UnsupportedCurrencyError> {
    return err(new UnsupportedCurrencyError('XXX'));
  }

  @Get('boom')
  boom(): never {
    throw new Error(SECRET);
  }
}

describe('Domain errors E2E tests', () => {
  let app: NestNodeApplication;

  beforeEach(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [CommonModule],
      controllers: [DomainErrorsProbeController],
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

  it.each([
    ['not-found', 404, 'PAYMENT_NOT_FOUND'],
    ['transition', 409, 'PAYMENT_INVALID_TRANSITION'],
    ['rejected', 422, 'PAYMENT_REJECTED'],
    ['currency', 422, 'UNSUPPORTED_CURRENCY'],
  ])('GET_%s_ReturnsStableShape', async (path, status, code) => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/probe/${path}`)
      .expect(status);

    expect(res.body).toMatchObject({ status, code });
    const { requestId } = errorBodySchema.parse(res.body);
    expect(requestId).toMatch(UUID_V7);
    expect(res.headers['x-request-id']).toBe(requestId);
  });

  it('GET_EachRequest_GetsADifferentRequestId', async () => {
    const first = await request(app.getHttpServer()).get(
      '/api/v1/probe/not-found',
    );
    const second = await request(app.getHttpServer()).get(
      '/api/v1/probe/not-found',
    );

    expect(first.headers['x-request-id']).not.toBe(
      second.headers['x-request-id'],
    );
  });

  it('GET_ClientRequestIdHeader_IsIgnored', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/probe/not-found')
      .set('X-Request-Id', CLIENT_REQUEST_ID);

    expect(res.headers['x-request-id']).not.toBe(CLIENT_REQUEST_ID);
  });

  it('GET_UnexpectedError_Returns500WithoutStackOrInternals', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/probe/boom')
      .expect(500);

    const body = JSON.stringify(res.body);
    expect(res.body).toMatchObject({
      status: 500,
      code: 'UNEXPECTED_ERROR',
      message: 'An unexpected error occurred.',
    });
    expect(body).not.toContain('hunter2');
    expect(body).not.toMatch(/stack|\.ts:\d+|node_modules|\bat\s/i);
    expect(res.body).not.toHaveProperty('stack');
    expect(errorBodySchema.parse(res.body).requestId).toMatch(UUID_V7);
  });
});
