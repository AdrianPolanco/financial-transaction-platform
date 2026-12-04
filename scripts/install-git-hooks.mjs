// Instala el hook pre-commit. Se ejecuta solo con `npm install` / `npm ci`.
// Escribe en `.git/hooks` en vez de cambiar `core.hooksPath`, para no desactivar
// hooks globales del desarrollador (que normalmente encadenan el del repo).
import { execFileSync } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';

const MARKER = '# hook:secret-scan';
const HOOK = `#!/bin/sh
${MARKER} (generado por scripts/install-git-hooks.mjs)
ROOT=$(git rev-parse --show-toplevel) || exit 1
# En ramas anteriores a este hook el script no existe.
[ -f "$ROOT/scripts/secret-scan.mjs" ] || exit 0
exec node "$ROOT/scripts/secret-scan.mjs" --staged
`;

function gitCommonDir() {
  try {
    return execFileSync('git', ['rev-parse', '--git-common-dir'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return null; // Sin repositorio (por ejemplo, dentro de una imagen Docker).
  }
}

const gitDir = gitCommonDir();
if (gitDir) {
  const hooksDir = join(resolve(gitDir), 'hooks');
  const hookPath = join(hooksDir, 'pre-commit');

  if (
    existsSync(hookPath) &&
    !readFileSync(hookPath, 'utf8').includes(MARKER)
  ) {
    console.warn(
      `[hooks] Ya existe ${hookPath} y no lo sobrescribo. Añádele: node scripts/secret-scan.mjs --staged`,
    );
  } else {
    mkdirSync(hooksDir, { recursive: true });
    writeFileSync(hookPath, HOOK);
    chmodSync(hookPath, 0o755);
    console.log(`[hooks] pre-commit instalado en ${hookPath}`);
  }
}
