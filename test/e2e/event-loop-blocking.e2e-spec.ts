import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { Controller, Get } from '@nestjs/common';
import { NestNodeApplication, NodeAdapter } from '@nestjs/platform-node';
import { Test } from '@nestjs/testing';
import { z } from 'zod';
import { AppModule } from '../../src/app.module.js';
import { configureApp } from '../../src/configure.app.js';

// Bitácora: docs/bitacora/2026-12-15-event-loop-bloqueado.md
const execFileAsync = promisify(execFile);
const BLOCK_MS = 600;
const HEALTH_PATH = '/api/v1/health/live';
const LAB_BLOCK_PATH = '/api/v1/lab/block';
const LAB_ASYNC_PATH = '/api/v1/lab/async-wait';

// Endpoint solo de prueba: bucle síncrono que ocupa el único hilo de JS.
@Controller('lab')
class BlockingProbeController {
  @Get('block')
  block() {
    const end = Date.now() + BLOCK_MS;
    while (Date.now() < end) {
      // ocupado a propósito
    }
    return { blockedMs: BLOCK_MS };
  }

  @Get('async-wait')
  async asyncWait() {
    await new Promise((resolve) => setTimeout(resolve, BLOCK_MS));
    return { waitedMs: BLOCK_MS };
  }
}

const timingSchema = z.object({ baselineMs: z.number(), duringMs: z.number() });

/**
 * El cliente corre en OTRO proceso: si fuera el mismo, el bucle también lo
 * congelaría y no mediría nada. Mide /health en reposo y mientras `slowPath`
 * ocupa (o no) el servidor.
 */
async function measureHealth(port: number, slowPath: string) {
  const script = `
    const base = 'http://127.0.0.1:${port}';
    const time = async (p) => { const t = performance.now(); await fetch(base + p); return performance.now() - t; };
    (async () => {
      const baselineMs = await time('${HEALTH_PATH}');
      const slow = fetch(base + '${slowPath}');
      await new Promise((r) => setTimeout(r, 100));
      const duringMs = await time('${HEALTH_PATH}');
      await slow;
      console.log(JSON.stringify({ baselineMs, duringMs }));
    })();
  `;
  const { stdout } = await execFileAsync(process.execPath, ['-e', script]);
  return timingSchema.parse(JSON.parse(stdout));
}

describe('Node lab: bloqueo del event loop vs /health', () => {
  let app: NestNodeApplication;
  let port: number;

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
      controllers: [BlockingProbeController],
    }).compile();
    app = moduleFixture.createNestApplication<NestNodeApplication>(
      new NodeAdapter(),
    );
    configureApp(app);
    await app.listen(0, '127.0.0.1');
    const address = app.getHttpServer().address();
    port = z.object({ port: z.number() }).parse(address).port;
  });

  afterAll(async () => {
    await app.close();
  });

  it('health_WhileSyncLoopBlocksTheLoop_WaitsForTheLoopToFinish', async () => {
    const { baselineMs, duringMs } = await measureHealth(port, LAB_BLOCK_PATH);

    expect(baselineMs).toBeLessThan(BLOCK_MS / 2);
    // /health se pidió ~100 ms después de empezar el bucle: no puede responder
    // hasta que termine, así que espera casi todo el bloqueo restante.
    expect(duringMs).toBeGreaterThan(BLOCK_MS * 0.6);
  });

  it('health_WhileAsyncWaitIsPending_RespondsImmediately', async () => {
    const { duringMs } = await measureHealth(port, LAB_ASYNC_PATH);

    expect(duringMs).toBeLessThan(BLOCK_MS / 2);
  });
});
