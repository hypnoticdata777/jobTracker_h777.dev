// Recorrido local sin interceptar ni simular respuestas de la API.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { PrismaClient } from '@prisma/client';
import { chromium } from 'playwright';

dotenv.config({ path: fileURLToPath(new URL('../backend/.env', import.meta.url)) });
const base = new URL(process.env.VERIFY_WEB_URL ?? 'http://localhost:5173');
const database = new URL(process.env.DATABASE_URL ?? '');
const local = (host) => ['localhost', '127.0.0.1', '[::1]'].includes(host);
assert(local(base.hostname) && base.protocol === 'http:', 'La interfaz de verificación debe ser HTTP local');
assert(local(database.hostname), 'La verificación requiere una base local, no remota');
assert(base.pathname === '/' && !base.search, 'Usa una dirección sin rutas ni parámetros');
const prisma = new PrismaClient();
const prefix = `navegador-${Date.now()}-${randomUUID().slice(0, 8)}`;
const password = 'Clave-local-para-verificacion-2026!';
const emails = [`${prefix}-a@example.test`, `${prefix}-b@example.test`];
const pageErrors = [];
let browser;
let checks = 0;
const url = path => new URL(path, base).href;
const responseFor = (page, method, path) => page.waitForResponse(response => {
  return response.request().method() === method && new URL(response.url()).pathname === path;
});
function ok(label) { checks++; console.log(`CORRECTO: ${label}`); }

try {
  const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  browser = await chromium.launch({
    ...(executablePath ? { executablePath } : {}),
    headless: true,
    args: ['--disable-dev-shm-usage'],
  });
  const contextA = await browser.newContext({ locale:'es-MX', timezoneId:'America/Mexico_City', viewport:{width:1280,height:900} });
  const contextB = await browser.newContext({ locale:'es-MX', timezoneId:'America/Mexico_City' });
  const pageA = await contextA.newPage();
  const pageB = await contextB.newPage();
  for (const page of [pageA,pageB]) {
    page.setDefaultTimeout(10000);
    page.on('pageerror', error=>pageErrors.push(error.message));
  }
  async function register(page,email,name) {
    await page.goto(url('/login'));
    await page.getByRole('link',{name:'Crear cuenta',exact:true}).click();
    await page.getByRole('heading',{name:'Crear cuenta',exact:true}).waitFor();
    // Comprobar que la navegación de vuelta también está disponible.
    await page.getByRole('link',{name:'Iniciar sesión',exact:true}).waitFor();
    if(name) await page.getByLabel('Nombre (opcional)',{exact:true}).fill(name);
    await page.getByLabel('Correo electrónico',{exact:true}).fill(email);
    await page.getByLabel('Contraseña',{exact:true}).fill(password);
    const responsePromise=responseFor(page,'POST','/api/auth/register');
    await page.getByRole('button',{name:'Crear cuenta',exact:true}).click();
    const response=await responsePromise;
    assert.equal(response.status(),201,'Registro real desde el formulario');
    const user=await response.json();
    const stored=await prisma.user.findUnique({where:{email}});
    assert(stored && stored.id===user.id,'Cuenta persistida en la misma base local');
    assert.equal(user.name,name || null);
    await page.getByRole('heading',{name:'Iniciar sesión',exact:true}).waitFor();
    return user;
  }
  async function login(page,email) {
    await page.getByLabel('Correo electrónico',{exact:true}).fill(email);
    await page.getByLabel('Contraseña',{exact:true}).fill(password);
    const responsePromise=responseFor(page,'POST','/api/auth/login');
    await page.getByRole('button',{name:'Iniciar sesión',exact:true}).click();
    assert.equal((await responsePromise).status(),200);
    await page.getByRole('heading',{name:'Mis postulaciones',exact:true}).waitFor();
  }
  await pageA.goto(url('/'));
  await pageA.getByRole('heading',{name:'Iniciar sesión',exact:true}).waitFor();
  assert.equal(new URL(pageA.url()).pathname,'/login');
  ok('ruta protegida redirige sin sesión');
  const a=await register(pageA,emails[0]);
  ok('registro sin nombre guarda null y redirige a iniciar sesión');
  await pageA.getByLabel('Correo electrónico').fill(emails[0]);
  await pageA.getByLabel('Contraseña').fill('incorrecta');
  await pageA.getByRole('button',{name:'Iniciar sesión',exact:true}).click();
  await pageA.getByText('Correo electrónico o contraseña incorrectos',{exact:true}).waitFor();
  await login(pageA,emails[0]);
  const cookie=(await contextA.cookies()).find(cookie=>cookie.name==='auth_token');
  assert(cookie && cookie.httpOnly && cookie.sameSite==='Lax');
  await pageA.reload();
  await pageA.getByRole('heading',{name:'Mis postulaciones'}).waitFor();
  await pageA.getByText('Aún no tienes vacantes. Agrega tu primera oportunidad para comenzar.').waitFor();
  ok('credenciales inválidas rechazadas, cookie real y sesión conservada al recargar');

  await pageA.getByRole('button',{name:'Agregar vacante',exact:true}).click();
  await pageA.getByLabel('Puesto',{exact:true}).fill('Desarrollador web de prueba');
  await pageA.getByLabel('Empresa',{exact:true}).fill('Empresa ficticia');
  await pageA.getByLabel('Ubicación',{exact:true}).fill('Ciudad de México');
  await pageA.getByLabel('Enlace de la vacante',{exact:true}).fill('https://example.com/vacante');
  await pageA.getByLabel('Fecha de postulación',{exact:true}).fill('2026-11-17');
  await pageA.getByLabel('Notas',{exact:true}).fill('Preparar entrevista');
  const createPromise=responseFor(pageA,'POST','/api/jobs');
  await pageA.getByRole('button',{name:'Guardar vacante',exact:true}).click();
  const createdResponse=await createPromise;
  assert.equal(createdResponse.status(),201);
  const job=await createdResponse.json();
  assert.equal(job.createdBy,a.id);
  assert.equal((await prisma.job.findUnique({where:{id:job.id}})).title,'Desarrollador web de prueba');
  await pageA.getByRole('heading',{name:'Desarrollador web de prueba',exact:true}).waitFor();
  await pageA.reload();
  await pageA.getByRole('heading',{name:'Desarrollador web de prueba',exact:true}).waitFor();
  await pageA.getByText('Postulación: 17/11/2026',{exact:false}).waitFor();
  ok('vacante creada en PostgreSQL, visible tras recarga y fecha mexicana sin desfase');

  await pageA.getByRole('button',{name:'Editar',exact:true}).click();
  assert.equal(await pageA.getByLabel('Fecha de postulación',{exact:true}).inputValue(),'2026-11-17');
  await pageA.getByLabel('Puesto',{exact:true}).fill('Puesto actualizado');
  await pageA.getByLabel('Notas',{exact:true}).fill('Nota actualizada');
  const editPromise=responseFor(pageA,'PATCH',`/api/jobs/${job.id}`);
  await pageA.getByRole('button',{name:'Guardar cambios',exact:true}).click();
  const edited=await editPromise;
  assert.equal(edited.status(),200);
  assert.equal((await edited.json()).statusChangedAt,job.statusChangedAt);
  await pageA.getByRole('heading',{name:'Puesto actualizado',exact:true}).waitFor();
  const changePromise=responseFor(pageA,'PATCH',`/api/jobs/${job.id}`);
  await pageA.getByRole('combobox',{name:'Estado de Puesto actualizado en Empresa ficticia',exact:true}).selectOption('OFFER');
  const changed=await changePromise;
  assert.equal(changed.status(),200);
  const changedJob=await changed.json();
  assert.equal(changedJob.status,'OFFER');
  assert(new Date(changedJob.statusChangedAt)>new Date(job.statusChangedAt));
  await pageA.reload();
  const status=pageA.getByRole('combobox',{name:'Estado de Puesto actualizado en Empresa ficticia',exact:true});
  await status.waitFor();
  assert.equal(await status.inputValue(),'OFFER');
  assert.equal((await prisma.job.findUnique({where:{id:job.id}})).notes,'Nota actualizada');
  ok('edición y oferta persistidas; statusChangedAt solo cambia con el estado');

  await register(pageB,emails[1],'Bruno');
  await login(pageB,emails[1]);
  await pageB.getByText('Aún no tienes vacantes. Agrega tu primera oportunidad para comenzar.').waitFor();
  const alienList=await contextB.request.get(url('/api/jobs'));
  assert.equal(alienList.status(),200);
  assert(!(await alienList.json()).some(row=>row.id===job.id));
  const alienEdit=await contextB.request.patch(url(`/api/jobs/${job.id}`),{data:{title:'Intento ajeno'}});
  assert.equal(alienEdit.status(),404);
  const alienDelete=await contextB.request.delete(url(`/api/jobs/${job.id}`));
  assert.equal(alienDelete.status(),404);
  assert.equal((await prisma.job.findUnique({where:{id:job.id}})).title,'Puesto actualizado');
  ok('segundo navegador aislado; la API rechaza edición y eliminación ajenas');

  await pageA.setViewportSize({width:390,height:844});
  assert.equal(await pageA.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  ok('vista móvil de 390 px sin desplazamiento horizontal');
  const canceled=new Promise(resolve=>pageA.once('dialog',async dialog=>{assert(dialog.message().startsWith('¿Eliminar'));await dialog.dismiss();resolve()}));
  await pageA.getByRole('button',{name:'Eliminar',exact:true}).click(); await canceled;
  assert(await prisma.job.findUnique({where:{id:job.id}}));
  const confirmed=new Promise(resolve=>pageA.once('dialog',async dialog=>{await dialog.accept();resolve()}));
  const deletePromise=responseFor(pageA,'DELETE',`/api/jobs/${job.id}`);
  await pageA.getByRole('button',{name:'Eliminar',exact:true}).click(); await confirmed;
  assert.equal((await deletePromise).status(),204);
  await pageA.getByText('Aún no tienes vacantes. Agrega tu primera oportunidad para comenzar.').waitFor();
  await pageA.reload();
  await pageA.getByText('Aún no tienes vacantes. Agrega tu primera oportunidad para comenzar.').waitFor();
  assert.equal(await prisma.job.findUnique({where:{id:job.id}}),null);
  ok('cancelar conserva la vacante; confirmar la elimina de PostgreSQL');

  await pageA.getByRole('button',{name:'Cerrar sesión',exact:true}).click();
  await pageA.getByRole('heading',{name:'Iniciar sesión',exact:true}).waitFor();
  assert(!(await contextA.cookies()).some(cookie=>cookie.name==='auth_token'));
  assert.equal((await contextA.request.get(url('/api/jobs'))).status(),401);
  // Cambiar de usuario en el mismo navegador comprueba también la limpieza de caché.
  await login(pageA,emails[1]);
  await pageA.getByText('Hola, Bruno',{exact:true}).waitFor();
  await pageA.getByText('Aún no tienes vacantes. Agrega tu primera oportunidad para comenzar.').waitFor();
  assert.deepEqual(pageErrors,[],'No deben existir errores JavaScript de ejecución');
  ok('cierre de sesión y cambio de cuenta sin datos en caché de la cuenta anterior');
  console.log(`CORRECTO: ${checks} grupos del recorrido real en Chromium; sin respuestas simuladas.`);
} finally {
  try { if(browser) await browser.close(); }
  finally {
    // Los correos aleatorios identifican exclusivamente las cuentas de este proceso.
    await prisma.user.deleteMany({where:{email:{in:emails}}});
    await prisma.$disconnect();
    console.log('Limpieza de las cuentas ficticias de navegador completada.');
  }
}
