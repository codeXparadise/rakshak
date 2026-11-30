#!/usr/bin/env node
/**
 * Cross-platform installer for RAKSHAK Responder (Windows, macOS, Linux).
 *
 * Order of execution:
 *   1. Download any missing local AI models into responder/model/<model>/
 *   2. Ensure Python AI service dependencies (ai-service/requirements.txt)
 *   3. Ensure Node.js dependencies (npm install)
 */

import fs from 'node:fs';
import path from 'node:path';
import {
  RESPONDER_ROOT,
  VENV_DIR,
  getVenvPythonPath,
  resolvePython,
  runCommandSync,
} from './python_env.mjs';

const MODEL_SCRIPT = path.join(RESPONDER_ROOT, 'scripts', 'download_models.py');
const REQUIREMENTS_FILE = path.join(RESPONDER_ROOT, 'ai-service', 'requirements.txt');
const NODE_MODULES_DIR = path.join(RESPONDER_ROOT, 'node_modules');

function parseArgs(argv) {
  const opts = {
    modelsOnly: false,
    check: false,
    forceModels: false,
    forcePip: false,
    forceNpm: false,
    skipPython: false,
    skipNpm: false,
    useVenv: false,
    json: false,
    modelDir: null,
    selectedModels: [],
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--models-only') opts.modelsOnly = true;
    else if (arg === '--check') opts.check = true;
    else if (arg === '--force-models' || arg === '--force') opts.forceModels = true;
    else if (arg === '--force-pip') opts.forcePip = true;
    else if (arg === '--force-npm') opts.forceNpm = true;
    else if (arg === '--skip-python') opts.skipPython = true;
    else if (arg === '--skip-npm') opts.skipNpm = true;
    else if (arg === '--venv') opts.useVenv = true;
    else if (arg === '--json') opts.json = true;
    else if (arg === '--model-dir' && argv[i + 1]) {
      opts.modelDir = path.resolve(argv[i + 1]);
      i += 1;
    } else if (arg === '--model' && argv[i + 1]) {
      opts.selectedModels.push(argv[i + 1]);
      i += 1;
    } else if (arg === '--help' || arg === '-h') {
      printHelp();
      process.exit(0);
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  return opts;
}

function printHelp() {
  console.log(`Usage: node scripts/install.mjs [options]

Options:
  --models-only     Only check/download missing AI models into model/
  --check           Verify models without downloading or modifying files
  --force-models    Re-download all models even if already present
  --model <name>    Target a specific model (laya-multilingual, cactus-mirage)
  --model-dir <dir> Override target model directory
  --venv            Create/use responder/.venv for Python dependencies
  --skip-python     Skip Python dependency installation
  --skip-npm        Skip npm install
  --force-pip       Run pip install even if imports already succeed
  --force-npm       Run npm install even if node_modules exists
  --json            Emit JSON output when used with --check / --models-only
  -h, --help        Show this help text`);
}

function arePythonDepsInstalled(python) {
  const code = runCommandSync(
    python.command,
    [
      ...python.prefixArgs,
      '-c',
      'import fastapi, uvicorn, httpx, PIL, laya, cactus, huggingface_hub',
    ],
    { stdio: 'ignore' },
  );
  return code === 0;
}

function ensureVenv(basePython) {
  const venvPython = getVenvPythonPath(VENV_DIR);
  if (!fs.existsSync(venvPython)) {
    console.log(`[SETUP] Creating Python virtual environment at ${VENV_DIR}...`);
    const code = runCommandSync(basePython.command, [
      ...basePython.prefixArgs,
      '-m',
      'venv',
      VENV_DIR,
    ]);
    if (code !== 0 || !fs.existsSync(venvPython)) {
      throw new Error('Failed to create Python virtual environment in responder/.venv');
    }
  }
  return { command: venvPython, prefixArgs: [], version: basePython.version };
}

function installPythonDependencies(python, opts) {
  let activePython = python;
  if (opts.useVenv && !fs.existsSync(getVenvPythonPath(VENV_DIR))) {
    activePython = ensureVenv(python);
  }

  if (!opts.forcePip && arePythonDepsInstalled(activePython)) {
    console.log(`[OK] Python AI dependencies already installed (${activePython.command})`);
    return;
  }

  console.log(`[SETUP] Installing Python AI dependencies from ${REQUIREMENTS_FILE}...`);
  const pipArgs = [
    ...activePython.prefixArgs,
    '-m',
    'pip',
    'install',
    '-r',
    REQUIREMENTS_FILE,
  ];
  let status = runCommandSync(activePython.command, pipArgs);

  // Fallback to local .venv if system Python blocks global pip (e.g., PEP 668 on Linux/macOS)
  if (status !== 0 && !fs.existsSync(getVenvPythonPath(VENV_DIR))) {
    console.warn(
      '[WARN] System pip install failed (e.g., externally-managed environment). Retrying in responder/.venv...',
    );
    activePython = ensureVenv(python);
    status = runCommandSync(activePython.command, [
      '-m',
      'pip',
      'install',
      '-r',
      REQUIREMENTS_FILE,
    ]);
  }

  if (status !== 0) {
    throw new Error(`Python dependency installation failed with exit code ${status}`);
  }
  console.log('[OK] Python AI dependencies installed.');
}

function installNodeDependencies(opts) {
  if (!opts.forceNpm && fs.existsSync(NODE_MODULES_DIR)) {
    console.log('[OK] Node.js dependencies already present (node_modules/).');
    return;
  }
  console.log('[SETUP] Installing Node.js dependencies (npm install)...');
  const isWin = process.platform === 'win32';
  const status = runCommandSync(isWin ? 'npm.cmd' : 'npm', ['install'], {
    shell: isWin,
  });
  if (status !== 0) {
    throw new Error(`npm install failed with exit code ${status}`);
  }
  console.log('[OK] Node.js dependencies installed.');
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const python = resolvePython({ preferVenv: true });

  const modelArgs = [...python.prefixArgs, MODEL_SCRIPT];
  if (opts.check) modelArgs.push('--check');
  if (opts.forceModels) modelArgs.push('--force');
  if (opts.json) modelArgs.push('--json');
  if (opts.modelDir) modelArgs.push('--model-dir', opts.modelDir);
  for (const name of opts.selectedModels) {
    modelArgs.push('--model', name);
  }

  if (!opts.json) {
    console.log(
      `[SETUP] Platform: ${process.platform}/${process.arch} | Python ${python.version} (${python.command})`,
    );
    console.log('[STEP 1] Checking & downloading missing AI models into responder/model/...');
  }

  const modelStatus = runCommandSync(python.command, modelArgs);
  if (modelStatus !== 0) {
    process.exit(modelStatus);
  }

  if (opts.check || opts.modelsOnly) {
    return;
  }

  if (!opts.skipPython) {
    console.log('[STEP 2] Checking Python AI service dependencies...');
    installPythonDependencies(python, opts);
  }

  if (!opts.skipNpm) {
    console.log('[STEP 3] Checking Node.js dependencies...');
    installNodeDependencies(opts);
  }

  console.log('[DONE] RAKSHAK Responder installation complete.');
}

try {
  main();
} catch (err) {
  console.error(`[ERROR] ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
}
