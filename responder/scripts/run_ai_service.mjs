#!/usr/bin/env node
/**
 * Cross-platform launcher for the RAKSHAK Responder local AI sidecar.
 * Resolves responder/.venv, RAKSHAK_PYTHON, or system python3/python/py -3.
 */

import path from 'node:path';
import { RESPONDER_ROOT, resolvePython, runCommandAsync } from './python_env.mjs';

const SERVER_SCRIPT = path.join(RESPONDER_ROOT, 'ai-service', 'server.py');

async function main() {
  const python = resolvePython({ preferVenv: true });
  const exitCode = await runCommandAsync(python.command, [
    ...python.prefixArgs,
    SERVER_SCRIPT,
    ...process.argv.slice(2),
  ]);
  process.exit(exitCode);
}

main().catch((err) => {
  console.error(`[ERROR] ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
