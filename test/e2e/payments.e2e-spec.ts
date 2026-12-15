import { NestNodeApplication, NodeAdapter } from '@nestjs/platform-node';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { z } from 'zod';
import { AppModule } from '../../src/app.module.js';
import { configureApp } from '../../src/configure.app.js';

const PAYMENTS_URL = '/api/v1/payments';
const PROBLEM_JSON = /application\/problem\+json/;
const MISSING_ID = '0199ffff-ffff-7fff-8fff-ffffffffffff';
const VALID_BODY = { amount: '10.50', currencyId: 'USD' };

const operationSchema = z.object({
  paymentId: z.string(),
  outcome: z.string(),
  currentStatus: z.string().nullable(),
});
const paymentSchema = z.object({
  id: z.string(),
  status: z.string(),
  amount: z.string(),
  currencyId: z.string(),
});
const problemSchema = z.object({
  code: z.string(),
  requestId: z.string(),
  errors: z.array(z.object({ pointer: z.string() })).optional(),
});

async function createApp(env: Record<string, string> = {}) {
  // El Fake se configura al construir el módulo, así que el entorno va antes.
  for (const [key, value] of Object.entries(env)) {
    vi.stubEnv(key, value);
  }
  const moduleFixture = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  const app = moduleFixture.createNestApplication<NestNodeApplication>(
    new NodeAdapter(),
  );
  configureApp(app);
  await app.init();
  return app;
}

async function createPayment(app: NestNodeApplication) {
  const res = await request(app.getHttpServer())
    .post(PAYMENTS_URL)
    .send(VALID_BODY)
    .expect(201);
  return operationSchema.parse(res.body).paymentId;
}

describe('Payments E2E tests', () => {
  let app: NestNodeApplication;

  afterEach(async () => {
    await app.close();
    vi.unstubAllEnvs();
  });

  describe('flujo completo contra el Fake', () => {
    beforeEach(async () => {
      app = await createApp();
    });

    it('POST_ValidBody_Returns201WithAuthorizedPayment', async () => {
      const res = await request(app.getHttpServer())
        .post(PAYMENTS_URL)
        .send(VALID_BODY)
        .expect(201);

      expect(res.body).toMatchObject({
        outcome: 'SUCCESS',
        currentStatus: 'AUTHORIZED',
        amount: '10.50',
        currencyId: 'USD',
      });
    });

    it('GET_ExistingPayment_ReturnsItsState', async () => {
      const id = await createPayment(app);

      const res = await request(app.getHttpServer())
        .get(`${PAYMENTS_URL}/${id}`)
        .expect(200);

      expect(paymentSchema.parse(res.body)).toMatchObject({
        id,
        status: 'AUTHORIZED',
        amount: '10.50',
        currencyId: 'USD',
      });
    });

    it('Capture_AuthorizedPayment_ReturnsCaptured', async () => {
      const id = await createPayment(app);

      const res = await request(app.getHttpServer())
        .post(`${PAYMENTS_URL}/${id}/capture`)
        .send(VALID_BODY)
        .expect(200);

      expect(res.body).toMatchObject({
        outcome: 'SUCCESS',
        currentStatus: 'CAPTURED',
      });
      const stored = await request(app.getHttpServer()).get(
        `${PAYMENTS_URL}/${id}`,
      );
      expect(paymentSchema.parse(stored.body).status).toBe('CAPTURED');
    });

    it('Cancel_AuthorizedPayment_ReturnsCancelled', async () => {
      const id = await createPayment(app);

      const res = await request(app.getHttpServer())
        .post(`${PAYMENTS_URL}/${id}/cancel`)
        .expect(200);

      expect(res.body).toMatchObject({
        outcome: 'SUCCESS',
        currentStatus: 'CANCELLED',
      });
    });

    it('Capture_AfterCancel_Returns409InvalidTransition', async () => {
      const id = await createPayment(app);
      await request(app.getHttpServer())
        .post(`${PAYMENTS_URL}/${id}/cancel`)
        .expect(200);

      const res = await request(app.getHttpServer())
        .post(`${PAYMENTS_URL}/${id}/capture`)
        .send(VALID_BODY)
        .expect(409)
        .expect('Content-Type', PROBLEM_JSON);

      expect(res.body).toMatchObject({ code: 'PAYMENT_INVALID_TRANSITION' });
    });

    it('Capture_RepeatedRequest_IsIdempotentSuccess', async () => {
      const id = await createPayment(app);
      const capture = () =>
        request(app.getHttpServer())
          .post(`${PAYMENTS_URL}/${id}/capture`)
          .send(VALID_BODY);

      await capture().expect(200);
      const second = await capture().expect(200);

      expect(second.body).toMatchObject({
        outcome: 'SUCCESS',
        effect: 'NO_OP',
        currentStatus: 'CAPTURED',
      });
    });

    it('GetCaptureCancel_UnknownPayment_Returns404', async () => {
      const server = app.getHttpServer();
      const url = `${PAYMENTS_URL}/${MISSING_ID}`;

      for (const res of [
        await request(server).get(url),
        await request(server).post(`${url}/capture`).send(VALID_BODY),
        await request(server).post(`${url}/cancel`),
      ]) {
        expect(res.status).toBe(404);
        expect(res.headers['content-type']).toMatch(PROBLEM_JSON);
        expect(res.body).toMatchObject({ code: 'PAYMENT_NOT_FOUND' });
        expect(problemSchema.parse(res.body).requestId).toBeTruthy();
      }
    });
  });

  describe('payloads inválidos', () => {
    beforeEach(async () => {
      app = await createApp();
    });

    it.each([
      ['amount con letras', { amount: 'abc', currencyId: 'USD' }, '/amount'],
      ['amount negativo', { amount: '-5', currencyId: 'USD' }, '/amount'],
      ['amount numérico', { amount: 10.5, currencyId: 'USD' }, '/amount'],
      [
        'moneda fuera de la tabla',
        { amount: '1', currencyId: 'XXX' },
        '/currencyId',
      ],
      ['moneda ausente', { amount: '1' }, '/currencyId'],
      ['campo desconocido', { ...VALID_BODY, extra: 1 }, ''],
    ])('POST_%s_Returns400WithDetail', async (_name, body, pointer) => {
      const res = await request(app.getHttpServer())
        .post(PAYMENTS_URL)
        .send(body)
        .expect(400)
        .expect('Content-Type', PROBLEM_JSON);

      const problem = problemSchema.parse(res.body);
      expect(problem.code).toBe('VALIDATION_ERROR');
      expect(problem.errors?.map((issue) => issue.pointer)).toContain(pointer);
    });

    it('Get_NonUuidId_Returns400', async () => {
      const res = await request(app.getHttpServer())
        .get(`${PAYMENTS_URL}/not-a-uuid`)
        .expect(400)
        .expect('Content-Type', PROBLEM_JSON);

      expect(problemSchema.parse(res.body).errors?.length).toBeGreaterThan(0);
    });

    it('Capture_InvalidBody_Returns400', async () => {
      await request(app.getHttpServer())
        .post(`${PAYMENTS_URL}/${MISSING_ID}/capture`)
        .send({ amount: 'x' })
        .expect(400);
    });
  });

  describe('respuestas del proveedor', () => {
    it('POST_ProviderRejects_Returns422', async () => {
      app = await createApp({ FAKE_PROVIDER_CREATION_OUTCOME: 'REJECTED' });

      const res = await request(app.getHttpServer())
        .post(PAYMENTS_URL)
        .send(VALID_BODY)
        .expect(422)
        .expect('Content-Type', PROBLEM_JSON);

      expect(res.body).toMatchObject({ code: 'PAYMENT_REJECTED' });
    });

    it('POST_ProviderUncertain_Returns201WithUnknownStatus', async () => {
      app = await createApp({ FAKE_PROVIDER_CREATION_OUTCOME: 'UNCERTAIN' });

      const res = await request(app.getHttpServer())
        .post(PAYMENTS_URL)
        .send(VALID_BODY)
        .expect(201);

      expect(res.body).toMatchObject({
        outcome: 'UNCERTAIN',
        currentStatus: 'UNKNOWN',
      });
    });

    it('Capture_ProviderRejects_Returns422AndKeepsAuthorized', async () => {
      app = await createApp({ FAKE_PROVIDER_CAPTURE_OUTCOME: 'REJECTED' });
      const created = await request(app.getHttpServer())
        .post(PAYMENTS_URL)
        .send(VALID_BODY)
        .expect(201);
      const id = operationSchema.parse(created.body).paymentId;

      await request(app.getHttpServer())
        .post(`${PAYMENTS_URL}/${id}/capture`)
        .send(VALID_BODY)
        .expect(422);

      const stored = await request(app.getHttpServer()).get(
        `${PAYMENTS_URL}/${id}`,
      );
      expect(paymentSchema.parse(stored.body).status).toBe('AUTHORIZED');
    });
  });
});
