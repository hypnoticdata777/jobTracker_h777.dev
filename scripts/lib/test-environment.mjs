import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import dotenv from 'dotenv';

export const projectRoot = fileURLToPath(new URL('../../', import.meta.url));
const defaultFile = fileURLToPath(new URL('../../backend/.env.test', import.meta.url));
const local = host => ['localhost', '127.0.0.1', '[::1]'].includes(host);

export function validateTestDatabaseUrl(value) {
  assert(value, 'Define TEST_DATABASE_URL; nunca se usa DATABASE_URL de desarrollo como alternativa');
  let url;
  try { url = new URL(value); } catch { throw new Error('TEST_DATABASE_URL no es una dirección válida'); }
  assert(['postgresql:', 'postgres:'].includes(url.protocol), 'La conexión de pruebas debe usar PostgreSQL');
  assert(local(url.hostname), 'La base de pruebas debe ser local');
  assert(decodeURIComponent(url.pathname) === '/jobtracker_test', 'La base exclusiva debe llamarse jobtracker_test');
  assert(decodeURIComponent(url.username) === 'jobtracker_test', 'El usuario exclusivo debe llamarse jobtracker_test');
  assert(!url.hash, 'La conexión no debe contener un fragmento');
  assert(!url.searchParams.has('schema') || url.searchParams.get('schema') === 'public', 'Las pruebas usan únicamente el esquema public');
  return url.href;
}

function port(value, fallback) {
  const result = value === undefined ? fallback : Number(value);
  assert(Number.isInteger(result) && result >= 1024 && result <= 65535, 'Puerto de pruebas inválido');
  return result;
}

export function getTestConfig({ env = process.env, filePath = defaultFile } = {}) {
  const file = filePath && existsSync(filePath) ? dotenv.parse(readFileSync(filePath)) : {};
  const source = { ...file, ...env };
  const databaseUrl = validateTestDatabaseUrl(source.TEST_DATABASE_URL);
  const apiPort = port(source.TEST_API_PORT, 4100);
  const webPort = port(source.TEST_WEB_PORT, 5174);
  assert(apiPort !== webPort, 'API e interfaz deben tener puertos distintos');
  const runId = source.TEST_RUN_ID ?? randomUUID();
  assert(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(runId), 'Identidad de ejecución inválida');
  const apiUrl = `http://127.0.0.1:${apiPort}`;
  const webUrl = `http://127.0.0.1:${webPort}`;
  const childEnv = {
    ...env,
    ...(source.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ? { PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH: source.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } : {}),
    DATABASE_URL: databaseUrl,
    DATABASE_URL_UNPOOLED: databaseUrl,
    NODE_ENV: 'test',
    JWT_SECRET: source.TEST_JWT_SECRET ?? 'clave-exclusiva-de-pruebas-no-produccion',
    JWT_EXPIRES_IN: '7d',
    TEST_DATABASE_URL: databaseUrl,
    TEST_RUN_ID: runId,
    TEST_API_PORT: String(apiPort),
    TEST_WEB_PORT: String(webPort),
    PORT: String(apiPort),
    API_PROXY_TARGET: apiUrl,
  };
  return { databaseUrl, apiPort, webPort, apiUrl, webUrl, runId, childEnv };
}

export async function assertTestServer(config, baseUrl = config.apiUrl) {
  const response = await fetch(new URL('/api/health', baseUrl), { signal: AbortSignal.timeout(3000) });
  assert.equal(response.status, 200, 'La API de pruebas debe responder correctamente');
  const data = await response.json();
  assert.equal(data.environment, 'test', 'Se rechazó un servidor que no está en modo de pruebas');
  assert.equal(data.testRunId, config.runId, 'Se rechazó un servidor de otra ejecución');
}
