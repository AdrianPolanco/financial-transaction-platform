// Escaneo de secretos con gitleaks. Lo usan el hook pre-commit y el CI.
//   --staged   contenido preparado para el commit (hook)
//   --history  historial completo del commit actual (CI)
// Usa `gitleaks` si está en el PATH; si no, la imagen de Docker fijada abajo.
// Si no puede escanear, falla: nunca deja pasar un commit sin revisar.
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const GITLEAKS_IMAGE = 'ghcr.io/gitleaks/gitleaks:v8.30.1';
const CONFIG_FILE = '.gitleaks.toml';
const MODE = Object.freeze({ staged: '--staged', history: '--history' });
// Código propio para las fugas: con 1 no se distinguen de un fallo de Docker.
const LEAKS_FOUND = 42;
const SCAN_FAILED = 1;

const git = (args, options = {}) =>
  execFileSync('git', args, { encoding: 'utf8', ...options });

const root = git(['rev-parse', '--show-toplevel']).trim();
process.chdir(root);

const hasNativeGitleaks = () =>
  spawnSync('gitleaks', ['version'], { stdio: 'ignore' }).status === 0;

/** Ejecuta gitleaks sobre `target`, en local o dentro del contenedor. */
function gitleaks(command, target, configDir, extraFlags = []) {
  const native = hasNativeGitleaks();
  const config = join(configDir, CONFIG_FILE);
  const flags = [
    '--redact',
    '--verbose',
    '--no-banner',
    `--exit-code=${LEAKS_FOUND}`,
    ...extraFlags,
  ];

  const [bin, args] = native
    ? ['gitleaks', [command, target, '--config', config, ...flags]]
    : [
        'docker',
        [
          'run',
          '--rm',
          '--volume',
          `${target}:/scan:ro`,
          '--volume',
          `${config}:/config/${CONFIG_FILE}:ro`,
          GITLEAKS_IMAGE,
          command,
          '/scan',
          '--config',
          `/config/${CONFIG_FILE}`,
          ...flags,
        ],
      ];

  const run = spawnSync(bin, args, { stdio: 'inherit' });

  if (run.status === 0) return 0;
  if (run.status === LEAKS_FOUND) {
    console.error('\n[gitleaks] Posible secreto detectado (ver arriba).');
  } else {
    console.error(
      '\n[gitleaks] No se pudo escanear. Instala gitleaks o arranca Docker Desktop.',
    );
  }
  return run.status ?? SCAN_FAILED;
}

/** Copia el contenido del index a una carpeta temporal y la escanea. */
function scanStaged() {
  const files = git([
    'diff',
    '--cached',
    '--name-only',
    '--diff-filter=ACMR',
    '-z',
  ]);
  if (!files) return 0;

  const temp = mkdtempSync(join(tmpdir(), 'secret-scan-'));
  try {
    const staged = join(temp, 'files');
    git(
      [
        'checkout-index',
        `--prefix=${staged.replaceAll('\\', '/')}/`,
        '-z',
        '--stdin',
      ],
      { input: files },
    );
    copyFileSync(join(root, CONFIG_FILE), join(temp, CONFIG_FILE));
    return gitleaks('dir', staged, temp);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

/** Escanea el historial de HEAD. Se monta el directorio de git: sirve en worktrees. */
function scanHistory() {
  const gitDir = resolve(git(['rev-parse', '--git-common-dir']).trim());
  // El SHA, no "HEAD": en un worktree el HEAD del directorio común es otro.
  // Sin otras ramas: un secreto en una no debe poner en rojo a las demás.
  const head = git(['rev-parse', 'HEAD']).trim();
  return gitleaks('git', gitDir, root, [`--log-opts=--full-history ${head}`]);
}

const mode = process.argv[2];
if (mode === MODE.staged) {
  process.exitCode = scanStaged();
} else if (mode === MODE.history) {
  process.exitCode = scanHistory();
} else {
  console.error(
    `Uso: node scripts/secret-scan.mjs ${Object.values(MODE).join('|')}`,
  );
  process.exitCode = 2;
}
