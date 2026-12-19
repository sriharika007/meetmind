import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express, { type Request, type Response } from 'express';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const APP_PORT = 3000;
const FASTAPI_PORT = Number(process.env.FASTAPI_PORT || 8001);
const FASTAPI_URL = `http://127.0.0.1:${FASTAPI_PORT}`;
const REQUIREMENTS_FILE = path.join(__dirname, 'backend', 'requirements.txt');
const VENV_DIR = path.join(__dirname, '.venv');
const VENV_PYTHON =
  process.platform === 'win32'
    ? path.join(VENV_DIR, 'Scripts', 'python.exe')
    : path.join(VENV_DIR, 'bin', 'python');
const GET_PIP_URL = 'https://bootstrap.pypa.io/get-pip.py';

let pythonProcess: ChildProcess | null = null;
let readyPromise: Promise<boolean> | null = null;
let lastBootstrapError: string | null = null;

function runProcess(
  command: string,
  args: string[],
  options: { cwd?: string; env?: NodeJS.ProcessEnv; label?: string } = {}
): Promise<number> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: options.cwd ?? __dirname,
      env: options.env ?? process.env,
      stdio: ['ignore', 'pipe', 'pipe'],
      shell: false,
    });

    const prefix = options.label ? `[${options.label}] ` : '';
    child.stdout?.on('data', (chunk: Buffer) => {
      process.stdout.write(`${prefix}${chunk.toString()}`);
    });
    child.stderr?.on('data', (chunk: Buffer) => {
      process.stderr.write(`${prefix}${chunk.toString()}`);
    });

    child.on('error', reject);
    child.on('close', (code) => resolve(code ?? 1));
  });
}

async function hasPythonDependencies(pythonBin: string): Promise<boolean> {
  if (pythonBin.includes(path.sep) && !fs.existsSync(pythonBin)) {
    return false;
  }
  try {
    const code = await runProcess(
      pythonBin,
      ['-c', 'import fastapi, uvicorn, groq, hindsight_client, dotenv, pydantic'],
      { cwd: __dirname }
    );
    return code === 0;
  } catch {
    return false;
  }
}

async function ensurePythonEnvironment(): Promise<string> {
  if (await hasPythonDependencies(VENV_PYTHON)) {
    return VENV_PYTHON;
  }

  if (await hasPythonDependencies('python3')) {
    return 'python3';
  }

  console.log('[server] Python backend dependencies not found. Bootstrapping .venv...');

  if (!fs.existsSync(VENV_PYTHON)) {
    const venvCode = await runProcess('python3', ['-m', 'venv', VENV_DIR], {
      label: 'venv',
    });
    if (venvCode !== 0 || !fs.existsSync(VENV_PYTHON)) {
      console.log('[server] Standard venv failed; retrying with --without-pip...');
      const noPipCode = await runProcess('python3', ['-m', 'venv', '--without-pip', VENV_DIR], {
        label: 'venv',
      });
      if (noPipCode !== 0 || !fs.existsSync(VENV_PYTHON)) {
        throw new Error('Failed to create Python virtual environment (.venv).');
      }
    }
  }

  const hasPip = (await runProcess(VENV_PYTHON, ['-m', 'pip', '--version'])) === 0;
  if (!hasPip) {
    console.log('[server] Installing pip inside .venv...');
    const res = await fetch(GET_PIP_URL);
    if (!res.ok) {
      throw new Error(`Failed to download pip installer (HTTP ${res.status}).`);
    }
    const scriptText = await res.text();
    const tmpScript = path.join(os.tmpdir(), `meetmind-get-pip-${process.pid}.py`);
    fs.writeFileSync(tmpScript, scriptText, 'utf8');
    try {
      const pipInstallCode = await runProcess(VENV_PYTHON, [tmpScript, '--no-input', '--quiet'], {
        label: 'pip-bootstrap',
      });
      if (pipInstallCode !== 0) {
        throw new Error('Failed to bootstrap pip inside .venv.');
      }
    } finally {
      try {
        fs.unlinkSync(tmpScript);
      } catch {
        // Ignore temp file cleanup error
      }
    }
  }

  console.log('[server] Installing Python packages from backend/requirements.txt...');
  const installCode = await runProcess(
    VENV_PYTHON,
    ['-m', 'pip', 'install', '--no-input', '--quiet', '-r', REQUIREMENTS_FILE],
    { label: 'pip' }
  );
  if (installCode !== 0) {
    throw new Error('Failed to install Python dependencies from backend/requirements.txt.');
  }

  return VENV_PYTHON;
}

async function isFastApiHealthy(): Promise<boolean> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1500);
    try {
      const res = await fetch(`${FASTAPI_URL}/api/health`, {
        signal: controller.signal,
      });
      return res.ok;
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return false;
  }
}

async function waitForFastApi(timeoutMs = 20000): Promise<boolean> {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    if (await isFastApiHealthy()) {
      return true;
    }
    if (!pythonProcess) {
      return false;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  return false;
}

function startFastApiProcess(pythonBin: string): void {
  stopFastApiBackend();
  pythonProcess = spawn(
    pythonBin,
    ['-m', 'uvicorn', 'backend.main:app', '--host', '127.0.0.1', '--port', String(FASTAPI_PORT)],
    {
      cwd: __dirname,
      env: {
        ...process.env,
        PYTHONUNBUFFERED: '1',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
      shell: false,
    }
  );

  pythonProcess.stdout?.on('data', (chunk: Buffer) => {
    process.stdout.write(`[fastapi] ${chunk.toString()}`);
  });

  pythonProcess.stderr?.on('data', (chunk: Buffer) => {
    process.stderr.write(`[fastapi] ${chunk.toString()}`);
  });

  pythonProcess.on('error', (err) => {
    console.error('[fastapi] process error:', err.message);
    pythonProcess = null;
  });

  pythonProcess.on('exit', (code, signal) => {
    console.error(`[fastapi] exited with code=${code} signal=${signal}`);
    pythonProcess = null;
  });
}

function stopFastApiBackend(): void {
  if (pythonProcess && !pythonProcess.killed) {
    pythonProcess.kill('SIGTERM');
    pythonProcess = null;
  }
}

async function ensureFastApiReady(): Promise<boolean> {
  if (await isFastApiHealthy()) {
    lastBootstrapError = null;
    return true;
  }

  if (readyPromise) {
    return readyPromise;
  }

  readyPromise = (async () => {
    try {
      const pythonBin = await ensurePythonEnvironment();
      if (!(await isFastApiHealthy())) {
        startFastApiProcess(pythonBin);
      }
      const healthy = await waitForFastApi(25000);
      if (!healthy) {
        lastBootstrapError = 'Python FastAPI backend did not respond in time on port 8001.';
      } else {
        lastBootstrapError = null;
      }
      return healthy;
    } catch (err) {
      lastBootstrapError = err instanceof Error ? err.message : String(err);
      console.error('[server] FastAPI bootstrap failed:', lastBootstrapError);
      return false;
    } finally {
      readyPromise = null;
    }
  })();

  return readyPromise;
}

process.on('SIGINT', () => {
  stopFastApiBackend();
  process.exit(0);
});

process.on('SIGTERM', () => {
  stopFastApiBackend();
  process.exit(0);
});

async function bootstrap(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.use('/api', async (req: Request, res: Response) => {
    const ready = await ensureFastApiReady();
    if (!ready) {
      res.status(502).json({
        detail: {
          error_code: 'FASTAPI_UNAVAILABLE',
          message:
            lastBootstrapError ||
            `Python FastAPI backend is unavailable on ${FASTAPI_URL}. Ensure Python dependencies from backend/requirements.txt are installed.`,
        },
      });
      return;
    }

    const targetUrl = new URL(req.originalUrl, FASTAPI_URL);
    if (targetUrl.origin !== FASTAPI_URL) {
      res.status(400).json({
        detail: {
          error_code: 'INVALID_REQUEST_PATH',
          message: 'Invalid API request path.',
        },
      });
      return;
    }

    const headers: Record<string, string> = {};
    if (req.headers['content-type']) {
      headers['content-type'] = String(req.headers['content-type']);
    }
    if (req.headers['accept']) {
      headers['accept'] = String(req.headers['accept']);
    }

    try {
      const hasBody = !['GET', 'HEAD'].includes(req.method.toUpperCase());
      const upstream = await fetch(targetUrl.toString(), {
        method: req.method,
        headers,
        body: hasBody ? JSON.stringify(req.body ?? {}) : undefined,
      });

      const contentType = upstream.headers.get('content-type') || 'application/json';
      const bodyText = await upstream.text();
      res.status(upstream.status).type(contentType).send(bodyText);
    } catch (err) {
      res.status(502).json({
        detail: {
          error_code: 'FASTAPI_UNAVAILABLE',
          message: `Python FastAPI backend is unavailable on ${FASTAPI_URL}. Ensure Python dependencies from backend/requirements.txt are installed.`,
          error: err instanceof Error ? err.message : String(err),
        },
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(APP_PORT, '0.0.0.0', () => {
    console.log(
      `MeetMind AI server listening on http://0.0.0.0:${APP_PORT} (FastAPI proxy -> ${FASTAPI_URL})`
    );
    // Warm up Python environment and FastAPI backend in the background immediately
    void ensureFastApiReady();
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  stopFastApiBackend();
  process.exit(1);
});
