import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const express = require('express');
const {createRequestLogger,errorHandler} = require('../../backend/dist/middleware/http.js');

async function withServer(app, work) {
  const server=app.listen(0,'127.0.0.1');
  await new Promise(resolve=>server.once('listening',resolve));
  try { await work(`http://127.0.0.1:${server.address().port}`); }
  finally { await new Promise(resolve=>server.close(resolve)); }
}

test('JSON inválido y cuerpo grande producen 400 y 413 sin reflejar la entrada', async () => {
  const logs=[];const app=express();
  app.use(createRequestLogger(entry=>logs.push(entry)));
  app.use(express.json({limit:'10kb'}));
  app.post('/api/auth/login',(_req,res)=>res.json({ok:true}));
  app.use(errorHandler);
  await withServer(app,async base=>{
    for (const [body,status] of [['{"password":"secreto"',400],[JSON.stringify({password:'secreto'.repeat(3000)}),413]]) {
      const response=await fetch(`${base}/api/auth/login?token=secreto`,{method:'POST',headers:{'Content-Type':'application/json',Cookie:'auth_token=secreto'},body});
      assert.equal(response.status,status);
      assert(!(await response.text()).includes('secreto'));
    }
  });
  assert.equal(logs.length,2);
  assert(!JSON.stringify(logs).includes('secreto'));
});

test('el registro guarda patrón de ruta y no identificadores, consultas, cuerpos o cookies', async () => {
  const logs=[];const app=express();
  app.use(createRequestLogger(entry=>logs.push(entry)));
  app.use(express.json());
  const router=express.Router();router.patch('/:id',(_req,res)=>res.status(204).end());
  app.use('/api/jobs',router);
  await withServer(app,async base=>{
    const response=await fetch(`${base}/api/jobs/secreto?password=secreto`,{method:'PATCH',headers:{'Content-Type':'application/json',Cookie:'auth_token=secreto'},body:JSON.stringify({password:'secreto'})});
    assert.equal(response.status,204);
  });
  assert.equal(logs[0].path,'/api/jobs/:id');
  assert.equal(logs[0].method,'PATCH');
  assert.equal(logs[0].status,204);
  assert(logs[0].durationMs>=0);
  assert(!JSON.stringify(logs).includes('secreto'));
});

test('un error inesperado responde 500 genérico y no registra la excepción sensible', async context => {
  const errors=[];context.mock.method(console,'error',entry=>errors.push(entry));
  const app=express();
  app.get('/fallo',()=>{throw Object.assign(new Error('password=secreto'),{body:{password:'secreto'},cookie:'auth_token=secreto'});});
  app.use(errorHandler);
  await withServer(app,async base=>{
    const response=await fetch(`${base}/fallo`);
    assert.equal(response.status,500);
    assert.deepEqual(await response.json(),{error:'Error interno del servidor'});
  });
  assert.equal(errors.length,1);
  assert(!errors.join().includes('secreto'));
});
