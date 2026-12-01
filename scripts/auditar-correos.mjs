// Auditoría de solo lectura: no imprime correos ni modifica cuentas.
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { PrismaClient } from '@prisma/client';
dotenv.config({ path: fileURLToPath(new URL('../backend/.env', import.meta.url)) });
const prisma = new PrismaClient();
try {
  const users = await prisma.user.findMany({ select: { id: true, email: true } });
  const groups = new Map();
  let changes = 0;
  for (const user of users) {
    const canonical = user.email.trim().toLowerCase();
    if (canonical !== user.email) changes++;
    groups.set(canonical, [...(groups.get(canonical) ?? []), user.id]);
  }
  const collisions = [...groups.values()].filter(ids => ids.length > 1);
  console.log(JSON.stringify({ usuarios: users.length, requierenNormalizacion: changes, gruposEnConflicto: collisions }));
  if (collisions.length) process.exitCode = 1;
} finally { await prisma.$disconnect(); }
