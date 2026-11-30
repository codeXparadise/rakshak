import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const RESPONDER_ROOT = path.resolve(__dirname, '..');
export const VENV_DIR = path.join(RESPONDER_ROOT, '.venv');

export function getVenvPythonPath(venvDir = VENV_DIR) {
  return process.platform === 'win32'
    ? path.join(venvDir, 'Scripts', 'python.exe')
    : path.join(venvDir, 'bin', 'python');
}

function probePython(command, prefixArgs = []) {
  const probe = spawnSync(
    command,
    [
      ...prefixArgs,
      '-c',
      'import sys; print(f"{sys.version_info[0]}.{sys.version_info[1]}")',
    ],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
  );
  if (probe.status !== 0) {
    return null;
  }
  const versionStr = (probe.stdout || '').trim();
  const [majorStr, minorStr] = versionStr.split('.');
  const major = Number(majorStr);
  const minor = Number(minorStr);
  if (!Number.isFinite(major) || !Number.isFinite(minor)) {
    return null;
  }
  if (major < 3 || (major === 3 && minor < 10)) {
    return null;
  }
  return { command, prefixArgs, version: versionStr };
}

/**
 * Resolve a Python 3.10+ interpreter across Windows, macOS, and Linux.
 * Prefers responder/.venv, then RAKSHAK_PYTHON, then system python3/python/py -3.
 */
export function resolvePython({ preferVenv = true } = {}) {
  const candidates = [];

  if (process.env.RAKSHAK_PYTHON) {
    candidates.push({ command: process.env.RAKSHAK_PYTHON, prefixArgs: [] });
  }

  if (preferVenv) {
    const venvPython = getVenvPythonPath();
    if (fs.existsSync(venvPython)) {
      candidates.push({ command: venvPython, prefixArgs: [] });
    }
  }

  if (process.platform === 'win32') {
    candidates.push(
      { command: 'python', prefixArgs: [] },
      { command: 'python3', prefixArgs: [] },
      { command: 'py', prefixArgs: ['-3'] },
    );
  } else {
    candidates.push(
      { command: 'python3', prefixArgs: [] },
      { command: 'python', prefixArgs: [] },
    );
  }

  for (const candidate of candidates) {
    const found = probePython(candidate.command, candidate.prefixArgs);
    if (found) {
      return found;
    }
  }

  throw new Error(
    'Python 3.10+ was not found in PATH (or RAKSHAK_PYTHON). Install Python 3.10+ and re-run setup.',
  );
}

export function runCommandSync(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: RESPONDER_ROOT,
    stdio: 'inherit',
    ...options,
  });
  return result.status ?? 1;
}

export function runCommandAsync(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: RESPONDER_ROOT,
      stdio: 'inherit',
      ...options,
    });
    child.on('error', reject);
    child.on('exit', (code, signal) => {
      if (signal) {
        resolve(1);
      } else {
        resolve(code ?? 1);
      }
    });
  });
}
