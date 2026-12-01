// Comprobación local de integración: no usa datos ni credenciales de producción.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { getTestConfig, assertTestServer } from './lib/test-environment.mjs';
import { PrismaClient } from '@prisma/client';

const config = getTestConfig();
const base = new URL(config.apiUrl);
const prisma = new PrismaClient({ datasources: { db: { url: config.databaseUrl } } });
const created = [];
const prefix = `verificacion-${Date.now()}-${randomUUID().slice(0, 8)}`;
const password = 'Clave-local-para-verificacion-2026!';
let total = 0;

async function request(path, { method = 'GET', cookie, body, raw } = {}) {
  const response = await fetch(new URL(path, base), {
    method,
    headers: { ...(body === undefined && raw === undefined ? {} : { 'Content-Type': 'application/json' }), ...(cookie ? { Cookie: cookie } : {}) },
    body: raw ?? (body === undefined ? undefined : JSON.stringify(body)),
    signal: AbortSignal.timeout(10000),
  });
  const data = response.status === 204 ? null : await response.json();
  return { response, data };
}
function status(result, expected, label) {
  assert.equal(result.response.status, expected, `${label}: se esperaba ${expected}, se recibió ${result.response.status}`);
  total++;
}
async function register(suffix, name) {
  const email = `${prefix}-${suffix}@example.test`;
  const submittedEmail = suffix === 'a' ? `  ${email.toUpperCase()}  ` : email;
  const result = await request('/api/auth/register', { method: 'POST', body: { email: submittedEmail, password, ...(name === undefined ? {} : { name }) } });
  // Guardar la identidad antes de otras aserciones para poder limpiarla si algo falla.
  if (result.response.status === 201) created.push({ id: result.data.id, email });
  status(result, 201, `Registro ${suffix}`);
  assert(!('passwordHash' in result.data) && !('password' in result.data), 'El registro no debe exponer contraseñas');
  assert.equal(result.data.email, email, 'El correo debe persistirse normalizado');
  const persisted = await prisma.user.findUnique({ where: { email } });
  assert(persisted && persisted.id === result.data.id, 'La API y la verificación deben utilizar la misma base');
  assert(persisted.passwordHash.startsWith('$argon2id$'), 'La contraseña debe guardarse con Argon2id');
  return result.data;
}
async function login(user) {
  const result = await request('/api/auth/login', { method: 'POST', body: { email: `  ${user.email.toUpperCase()}  `, password } });
  status(result, 200, 'Inicio de sesión');
  assert(!('passwordHash' in result.data));
  const header = result.response.headers.getSetCookie().find(value => value.startsWith('auth_token='));
  assert(header && /HttpOnly/i.test(header) && /SameSite=Lax/i.test(header), 'Cookie de sesión esperada');
  return header.split(';')[0];
}

try {
  await assertTestServer(config);
  status(await request('/api/health'), 200, 'Salud de la API');
  for (const [method, path] of [['GET','/api/jobs'],['POST','/api/jobs'],['PATCH','/api/jobs/1'],['DELETE','/api/jobs/1']]) {
    status(await request(path, { method, ...(method === 'POST' || method === 'PATCH' ? {body:{}} : {}) }), 401, 'Operación sin sesión');
  }
  const a = await register('a', '  Ana  ');
  const b = await register('b', 'Bruno');
  assert.equal(a.name, 'Ana');
  const cookieA = await login(a);
  const cookieB = await login(b);
  status(await request('/api/auth/register',{method:'POST',body:{email:` ${a.email.toUpperCase()} `,password}}),409,'Duplicado después de normalizar');
  const concurrentEmail=`${prefix}-concurrente@example.test`;
  const concurrent=await Promise.all([concurrentEmail,` ${concurrentEmail.toUpperCase()} `].map(email=>request('/api/auth/register',{method:'POST',body:{email,password}})));
  for(const result of concurrent) if(result.response.status===201) created.push({id:result.data.id,email:concurrentEmail});
  assert.deepEqual(concurrent.map(result=>result.response.status).sort(),[201,409]);
  total+=2;
  status(await request('/api/auth/login',{method:'POST',raw:'{"password":"secreto"'}),400,'JSON mal formado');
  status(await request('/api/auth/login',{method:'POST',body:{password:'x'.repeat(11000)}}),413,'Cuerpo demasiado grande');

  const me = await request('/api/auth/me', { cookie: cookieA });
  status(me, 200, 'Restauración de sesión');
  assert.equal(me.data.id, a.id);
  status(await request('/api/auth/register', {method:'POST',body:{email:a.email,password}}), 409, 'Correo repetido');
  status(await request('/api/auth/login', {method:'POST',body:{email:a.email,password:'incorrecta'}}), 401, 'Contraseña incorrecta');
  status(await request('/api/jobs', {method:'POST',cookie:cookieA,body:{title:'',company:'Ejemplo'}}), 400, 'Vacante inválida');
  status(await request('/api/jobs', {method:'POST',cookie:cookieA,body:{title:'Puesto',company:'Ejemplo',url:'javascript:alert(1)'}}), 400, 'Enlace no permitido');
  const createdJob = await request('/api/jobs', {method:'POST',cookie:cookieA,body:{title:'Desarrollador de prueba',company:'Empresa ficticia',notes:'Nota inicial',appliedAt:'2026-11-17',createdBy:b.id}});
  status(createdJob, 201, 'Crear vacante');
  const job = createdJob.data;
  for (const appliedAt of ['2026-02-30','1900-02-29','2026-04-31','0000-01-01']) {
    status(await request(`/api/jobs/${job.id}`,{method:'PATCH',cookie:cookieA,body:{appliedAt}}),400,'Fecha imposible');
  }
  const leap=await request(`/api/jobs/${job.id}`,{method:'PATCH',cookie:cookieA,body:{appliedAt:'2024-02-29'}});
  status(leap,200,'Fecha bisiesta válida');
  assert.equal(leap.data.appliedAt,'2024-02-29T00:00:00.000Z');
  const resetDate=await request(`/api/jobs/${job.id}`,{method:'PATCH',cookie:cookieA,body:{appliedAt:'2026-11-17'}});
  status(resetDate,200,'Restaurar fecha de calendario');

  assert.equal(job.createdBy,a.id,'El servidor debe ignorar un propietario elegido por el cliente');
  assert.equal(job.status,'SAVED');
  assert.equal(job.appliedAt,'2026-11-17T00:00:00.000Z');
  assert.equal((await prisma.job.findUnique({where:{id:job.id}})).createdBy,a.id);
  const own = await request('/api/jobs', {cookie:cookieA});
  status(own,200,'Consultar vacantes propias');
  assert(own.data.some(row=>row.id===job.id));
  const alien = await request('/api/jobs', {cookie:cookieB});
  status(alien,200,'Consultar vacantes del segundo usuario');
  assert(!alien.data.some(row=>row.id===job.id));
  status(await request(`/api/jobs/${job.id}`,{method:'PATCH',cookie:cookieB,body:{status:'OFFER'}}),404,'Modificar vacante ajena');
  status(await request(`/api/jobs/${job.id}`,{method:'DELETE',cookie:cookieB}),404,'Eliminar vacante ajena');
  assert.equal((await prisma.job.findUnique({where:{id:job.id}})).status,'SAVED');
  const edited = await request(`/api/jobs/${job.id}`,{method:'PATCH',cookie:cookieA,body:{title:'Puesto editado',notes:'Nota editada'}});
  status(edited,200,'Editar campos sin cambiar estado');
  assert.equal(edited.data.statusChangedAt,job.statusChangedAt);
  const changed = await request(`/api/jobs/${job.id}`,{method:'PATCH',cookie:cookieA,body:{status:'APPLIED'}});
  status(changed,200,'Cambiar estado');
  assert(new Date(changed.data.statusChangedAt)>new Date(job.statusChangedAt));
  const unchanged = await request(`/api/jobs/${job.id}`,{method:'PATCH',cookie:cookieA,body:{status:'APPLIED'}});
  status(unchanged,200,'Conservar estado');
  assert.equal(unchanged.data.statusChangedAt,changed.data.statusChangedAt);
  const persistedJob=await prisma.job.findUnique({where:{id:job.id}});
  assert.equal(persistedJob.title,'Puesto editado');
  assert.equal(persistedJob.status,'APPLIED');
  assert.equal(persistedJob.notes,'Nota editada');
  status(await request(`/api/jobs/${job.id}`,{method:'PATCH',cookie:cookieA,body:{}}),400,'Edición vacía');
  status(await request(`/api/jobs/${job.id}`,{method:'PATCH',cookie:cookieA,body:{status:'INEXISTENTE'}}),400,'Estado inválido');
  status(await request('/api/jobs/no-es-id',{method:'DELETE',cookie:cookieA}),404,'Identificador inválido');
  status(await request(`/api/jobs/${job.id}`,{method:'DELETE',cookie:cookieA}),204,'Eliminar vacante propia');
  assert.equal(await prisma.job.findUnique({where:{id:job.id}}),null);
  status(await request(`/api/jobs/${job.id}`,{method:'DELETE',cookie:cookieA}),404,'Eliminar vacante ya eliminada');
  const logout=await request('/api/auth/logout',{method:'POST',cookie:cookieA});
  status(logout,200,'Cerrar sesión');
  assert(logout.response.headers.getSetCookie().some(value=>value.startsWith('auth_token=;')));
  status(await request('/api/auth/me'),401,'Sesión cerrada sin cookie');
  const omitted=await register('sin-nombre');
  assert.equal(omitted.name,null);
  const empty=await register('nombre-vacio','');
  assert.equal(empty.name,null);
  const spaces=await register('espacios','   ');
  assert.equal(spaces.name,null);
  status(await request('/api/auth/register',{method:'POST',body:{email:`${prefix}-tipo@example.test`,password,name:42}}),400,'Tipo de nombre inválido');
  console.log(`CORRECTO: ${total} respuestas HTTP comprobadas con PostgreSQL real; contraseñas, persistencia, fechas, aislamiento y nombre opcional verificados.`);
} finally {
  // Solo se limpian coincidencias exactas de id y correo creadas por este proceso.
  if (created.length) {
    await prisma.user.deleteMany({where:{OR:created}});
    console.log(`Limpieza: ${created.length} cuentas de verificación y sus vacantes eliminadas.`);
  }
  await prisma.$disconnect();
}
