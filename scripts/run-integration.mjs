import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdirSync, openSync, closeSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { getTestConfig, assertTestServer, projectRoot } from './lib/test-environment.mjs';

const config = getTestConfig();
const mode = process.argv[2];
assert([undefined, '--api', '--browser'].includes(mode), 'Modo de integración desconocido');
const children = [];
const results = join(projectRoot, 'work/test-results');
mkdirSync(results, { recursive: true });

async function freePort(port) {
  await new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once('error', () => reject(new Error(`El puerto ${port} está ocupado; no se usará ni detendrá ese servicio`)));
    probe.listen(port, '127.0.0.1', () => probe.close(resolve));
  });
}
function start(args, { cwd = projectRoot, log } = {}) {
  const fd = log ? openSync(join(results, log), 'w') : undefined;
  const child = spawn(process.execPath, args, {
    cwd, env: config.childEnv, detached: process.platform !== 'win32',
    stdio: log ? ['ignore', fd, fd] : 'inherit',
  });
  if (fd !== undefined) closeSync(fd);
  // Evitar eventos sin manejar; el estado de error se inspecciona al esperar.
  child.on('error', error => { child.startError = error; });
  children.push(child);
  return child;
}
function finished(child) {
  return new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('close', (code, signal) => code === 0 ? resolve() : reject(new Error(`Comando fallido: código ${code}, señal ${signal ?? 'ninguna'}`)));
  });
}
async function ready(child, check) {
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    if (child.startError) throw child.startError;
    assert(child.exitCode === null && child.signalCode === null, 'El servidor terminó antes de estar disponible; revisa work/test-results');
    try { await check(); return; } catch { await delay(250); }
  }
  throw new Error('No se confirmó disponibilidad en 30 segundos; revisa work/test-results');
}
async function stop(child) {
  if (child.exitCode !== null || child.signalCode !== null || !child.pid) return;
  const signal = name => {
    try { process.kill(process.platform === 'win32' ? child.pid : -child.pid, name); }
    catch (error) { if (error.code !== 'ESRCH') throw error; }
  };
  signal('SIGTERM');
  await Promise.race([new Promise(resolve => child.once('close', resolve)), delay(3000)]);
  if (child.exitCode === null && child.signalCode === null) {
    signal('SIGKILL');
    await new Promise(resolve => child.once('close', resolve));
  }
}
let interrupted = false;
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => {
  interrupted = true;
  process.exitCode = 1;
  for (const child of children) {
    if (child.pid && child.exitCode === null && child.signalCode === null) {
      try { process.kill(process.platform === 'win32' ? child.pid : -child.pid, 'SIGTERM'); } catch { /* El proceso ya pudo terminar. */ }
    }
  }
});
try {
  await freePort(config.apiPort);
  await freePort(config.webPort);
  await finished(start(['node_modules/prisma/build/index.js', 'migrate', 'deploy', '--schema', 'backend/prisma/schema.prisma']));
  await finished(start(['scripts/check-email-migration.mjs']));
  const api = start(['backend/dist/server.js'], { log: 'api.log' });
  await ready(api, () => assertTestServer(config));
  if (mode !== '--api') {
    const web = start([join(projectRoot, 'node_modules/vite/bin/vite.js'), 'preview', '--host', '127.0.0.1', '--port', String(config.webPort), '--strictPort'], { cwd: join(projectRoot, 'frontend'), log: 'web.log' });
    await ready(web, async () => {
      const response = await fetch(config.webUrl, { signal: AbortSignal.timeout(2000) });
      assert.equal(response.status, 200);
      assert((await response.text()).includes('Seguimiento de postulaciones'));
      await assertTestServer(config, config.webUrl);
    });
  }
  if (mode !== '--browser') await finished(start(['scripts/verificar-api.mjs']));
  if (mode !== '--api') await finished(start(['scripts/verificar-navegador.mjs']));
  assert(!interrupted, 'Ejecución interrumpida');
  console.log('CORRECTO: integración sobre base exclusiva; registros en work/test-results');
} finally {
  for (const child of children.toReversed()) await stop(child);
}
