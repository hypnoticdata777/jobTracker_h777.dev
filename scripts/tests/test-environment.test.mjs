import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { getTestConfig, validateTestDatabaseUrl, projectRoot } from '../lib/test-environment.mjs';

const valid = 'postgresql://jobtracker_test:test_password@127.0.0.1:5433/jobtracker_test';
test('la configuración de pruebas no hereda la base de desarrollo', () => {
  assert.throws(() => getTestConfig({ env: { DATABASE_URL: 'postgresql://jobtracker:password@localhost/jobtracker_dev' }, filePath: null }), /TEST_DATABASE_URL/);
  const source = { TEST_DATABASE_URL: valid, DATABASE_URL: 'no-debe-usarse' };
  const result = getTestConfig({ env: source, filePath: null });
  assert.equal(result.childEnv.DATABASE_URL, valid);
  assert.equal(result.childEnv.DATABASE_URL_UNPOOLED, valid);
  assert.equal(result.childEnv.NODE_ENV, 'test');
  assert.equal(source.DATABASE_URL, 'no-debe-usarse');
});
for (const [name, url] of [
  ['base de desarrollo', valid.replace('5433/jobtracker_test', '5433/jobtracker_dev')],
  ['usuario de desarrollo', valid.replace('jobtracker_test:', 'jobtracker:')],
  ['base remota', valid.replace('127.0.0.1', 'example.com')],
  ['otro protocolo', valid.replace('postgresql:', 'https:')],
  ['esquema ajeno', `${valid}?schema=privado`],
]) test(`rechaza ${name} antes de conectar`, () => assert.throws(() => validateTestDatabaseUrl(url)));

test('rechaza puertos iguales, puertos inválidos e identidad manipulada', () => {
  const env = { TEST_DATABASE_URL: valid };
  for (const overrides of [{TEST_API_PORT:'5174'}, {TEST_WEB_PORT:'0'}, {TEST_API_PORT:'abc'}, {TEST_RUN_ID:'no-es-uuid'}]) {
    assert.throws(() => getTestConfig({ env: {...env,...overrides}, filePath:null }));
  }
});

test('el ejecutor y el servidor rechazan desarrollo sin hacer solicitudes ni migrar', () => {
  const env = {...process.env, TEST_DATABASE_URL: valid.replace('5433/jobtracker_test','5433/jobtracker_dev')};
  const runner = spawnSync(process.execPath, ['scripts/run-integration.mjs'], { cwd:projectRoot, env, encoding:'utf8' });
  assert.notEqual(runner.status,0);
  assert(runner.stderr.includes('base exclusiva'));
  assert(!runner.stdout.includes('migrations'));
  const server = spawnSync(process.execPath, ['backend/dist/server.js'], {
    cwd:projectRoot, encoding:'utf8',
    env:{...process.env, NODE_ENV:'test', DATABASE_URL:'postgresql://jobtracker:password@localhost/jobtracker_dev', JWT_SECRET:'clave-de-prueba-local-exclusiva', TEST_RUN_ID:'d28b0e43-d14e-49ef-94fe-915ea2b8b7a1'},
  });
  assert.notEqual(server.status,0);
  assert(server.stderr.includes('modo test exige'));
  assert(!server.stdout.includes('disponible'));
});

test('una identidad de servidor ajena se rechaza mediante una consulta de salud de solo lectura', async () => {
  const { createServer } = await import('node:http');
  const { assertTestServer } = await import('../lib/test-environment.mjs');
  const methods = [];
  const server = createServer((req,res)=>{
    methods.push(req.method);
    res.setHeader('Content-Type','application/json');
    res.end(JSON.stringify({environment:'test',testRunId:'otra-ejecucion'}));
  }).listen(0,'127.0.0.1');
  await new Promise(resolve=>server.once('listening',resolve));
  try {
    const config=getTestConfig({env:{TEST_DATABASE_URL:valid},filePath:null});
    await assert.rejects(()=>assertTestServer(config,`http://127.0.0.1:${server.address().port}`),/otra ejecución/);
    assert.deepEqual(methods,['GET']);
  } finally { await new Promise(resolve=>server.close(resolve)); }
});

test('un puerto ocupado aborta el ejecutor y conserva el servicio existente', async () => {
  const {createServer}=await import('node:net');
  const server=createServer().listen(0,'127.0.0.1');
  await new Promise(resolve=>server.once('listening',resolve));
  try {
    const result=spawnSync(process.execPath,['scripts/run-integration.mjs'],{
      cwd:projectRoot,encoding:'utf8',env:{...process.env,TEST_DATABASE_URL:valid,TEST_API_PORT:String(server.address().port)},
    });
    assert.notEqual(result.status,0);
    assert(result.stderr.includes('ocupado'));
    assert(!result.stdout.includes('migrations'));
    assert(server.listening);
  } finally {await new Promise(resolve=>server.close(resolve));}
});

test('el archivo exclusivo acepta Chromium y las variables explícitas tienen prioridad', async () => {
  const {mkdtempSync,writeFileSync,rmSync}=await import('node:fs');
  const {tmpdir}=await import('node:os');
  const {join}=await import('node:path');
  const directory=mkdtempSync(join(tmpdir(),'jobtracker-config-'));
  try {
    const filePath=join(directory,'.env.test');
    writeFileSync(filePath,`TEST_DATABASE_URL=${valid}\nTEST_API_PORT=4200\nPLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/ruta/chromium\n`);
    const config=getTestConfig({env:{TEST_API_PORT:'4300'},filePath});
    assert.equal(config.apiPort,4300);
    assert.equal(config.childEnv.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,'/ruta/chromium');
    assert.throws(()=>getTestConfig({env:{TEST_DATABASE_URL:'invalida'},filePath}));
  } finally {rmSync(directory,{recursive:true,force:true});}
});

test('el navegador rechaza otra identidad sin intentar conectarse a la base para limpiar', async () => {
  const {createServer}=await import('node:http');
  const {spawn}=await import('node:child_process');
  const server=createServer((_req,res)=>{
    res.setHeader('Content-Type','application/json');
    res.end(JSON.stringify({environment:'test',testRunId:'otra-ejecucion'}));
  }).listen(0,'127.0.0.1');
  await new Promise(resolve=>server.once('listening',resolve));
  try {
    const result=await new Promise((resolve,reject)=>{
      const child=spawn(process.execPath,['scripts/verificar-navegador.mjs'],{
        cwd:projectRoot,env:{...process.env,TEST_DATABASE_URL:valid.replace(':5433/',':1/'),TEST_WEB_PORT:String(server.address().port)},stdio:['ignore','pipe','pipe'],
      });
      let stderr='';child.stderr.on('data',chunk=>{stderr+=chunk;});child.stdout.resume();
      child.on('error',reject);child.on('close',code=>resolve({code,stderr}));
    });
    assert.notEqual(result.code,0);
    assert(result.stderr.includes('otra ejecución'));
    assert(!result.stderr.includes('PrismaClient'));
  } finally {await new Promise(resolve=>server.close(resolve));}
});
