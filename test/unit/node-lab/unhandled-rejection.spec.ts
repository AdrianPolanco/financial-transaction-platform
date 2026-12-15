import { spawnSync } from 'node:child_process';

// Bitácora: docs/bitacora/2026-12-15-promesa-sin-await.md
// Cada caso corre en un proceso Node aparte: una rechazada sin manejar dentro
// del propio proceso de Vitest lo haría fallar por otra razón.
const FAILING_PROMISE = `
  async function charge() { throw new Error('gateway down'); }
  charge(); // sin await ni catch
  setTimeout(() => console.log('STILL_ALIVE'), 50);
`;

function runNode(code: string) {
  return spawnSync(process.execPath, ['-e', code], { encoding: 'utf8' });
}

describe('Node lab: promesa sin await', () => {
  it('unhandledRejection_NoHandler_CrashesProcessWithExitCode1', () => {
    const result = runNode(FAILING_PROMISE);

    expect(result.status).toBe(1);
    expect(result.stderr).toContain('gateway down');
    expect(result.stdout).not.toContain('STILL_ALIVE');
  });

  it('unhandledRejection_WithProcessHandler_KeepsRunningAndReportsError', () => {
    const result = runNode(`
      process.on('unhandledRejection', (e) => console.log('CAUGHT:' + e.message));
      ${FAILING_PROMISE}
    `);

    expect(result.status).toBe(0);
    expect(result.stdout).toContain('CAUGHT:gateway down');
    expect(result.stdout).toContain('STILL_ALIVE');
  });

  it('await_InsideTryCatch_HandlesTheErrorWithoutCrashing', () => {
    const result = runNode(`
      async function charge() { throw new Error('gateway down'); }
      (async () => {
        try { await charge(); } catch (e) { console.log('HANDLED:' + e.message); }
      })();
    `);

    expect(result.status).toBe(0);
    expect(result.stdout).toContain('HANDLED:gateway down');
  });
});
