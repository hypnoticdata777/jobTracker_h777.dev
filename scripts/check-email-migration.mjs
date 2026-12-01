import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { PrismaClient } from '@prisma/client';
import { getTestConfig, projectRoot } from './lib/test-environment.mjs';

const config = getTestConfig();
const prisma = new PrismaClient({ datasources: { db: { url: config.databaseUrl } } });
const created = [];
const tag = `migracion-${randomUUID()}`;
const canonical = `${tag}@example.test`;
async function execute(args) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, { cwd: projectRoot, env: config.childEnv, stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '';
    child.stdout.on('data', chunk => { output += chunk; });
    child.stderr.on('data', chunk => { output += chunk; });
    child.on('error', reject);
    child.on('close', code => resolve({ code, output }));
  });
}
const migrateArgs = ['node_modules/prisma/build/index.js', 'db', 'execute', '--file', 'backend/prisma/migrations/20261130180000_normalize_emails/migration.sql', '--schema', 'backend/prisma/schema.prisma'];
try {
  for (const email of [canonical.toUpperCase(), canonical]) {
    created.push(await prisma.user.create({ data: { email, passwordHash: 'dato-ficticio-sin-sesion' } }));
  }
  const audit = await execute(['scripts/auditar-correos.mjs']);
  assert.equal(audit.code, 1, 'La auditoría debe señalar la colisión');
  assert(!audit.output.includes(canonical), 'La auditoría no debe imprimir correos');
  const failed = await execute(migrateArgs);
  assert.notEqual(failed.code, 0, 'Una colisión debe detener la migración');
  assert(failed.output.includes('correos equivalentes'));
  for (const user of created) {
    assert.equal((await prisma.user.findUnique({ where: { id: user.id } })).email, user.email, 'La colisión no debe modificar cuentas');
  }
  await prisma.user.delete({ where: { id: created[1].id } });
  const success = await execute(migrateArgs);
  assert.equal(success.code, 0, 'La migración debe permitir datos sin colisión');
  assert.equal((await prisma.user.findUnique({ where: { id: created[0].id } })).email, canonical);
  console.log('CORRECTO: auditoría sin correos, colisión abortada y normalización histórica conservando identidad');
} finally {
  if (created.length) await prisma.user.deleteMany({ where: { id: { in: created.map(user => user.id) } } });
  await prisma.$disconnect();
}
