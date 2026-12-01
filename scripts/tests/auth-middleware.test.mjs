import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
process.env.NODE_ENV='test';
process.env.DATABASE_URL='postgresql://jobtracker_test:test_password@127.0.0.1:5433/jobtracker_test';
process.env.JWT_SECRET='clave-exclusiva-del-test-de-middleware';
process.env.TEST_RUN_ID='d28b0e43-d14e-49ef-94fe-915ea2b8b7a1';
const require=createRequire(import.meta.url);
const jwt=require('jsonwebtoken');
const {requireAuth}=require('../../backend/dist/middleware/auth.js');
const {prisma}=require('../../backend/dist/db.js');
function replaceFind(context, implementation) {
  const original=prisma.user.findUnique;
  const replacement=context.mock.fn(implementation);
  prisma.user.findUnique=replacement;
  assert.equal(prisma.user.findUnique,replacement);
  context.after(()=>{prisma.user.findUnique=original;});
  return replacement;
}
async function invoke(token) {
  return new Promise(resolve=>{
    const response={statusCode:200,status(code){this.statusCode=code;return this;},json(body){resolve({status:this.statusCode,body});return this;}};
    requireAuth({cookies:{auth_token:token}},response,()=>resolve({status:200}));
  });
}
test('token vencido produce 401 sin consultar usuarios',async context=>{
  const find=replaceFind(context,()=>{throw new Error('No debe consultar');});
  const token=jwt.sign({userId:1},process.env.JWT_SECRET,{expiresIn:-1});
  assert.equal((await invoke(token)).status,401);
  assert.equal(find.mock.callCount(),0);
});
test('usuario eliminado produce 404',async context=>{
  replaceFind(context,async()=>null);
  assert.equal((await invoke(jwt.sign({userId:1},process.env.JWT_SECRET))).status,404);
});
test('fallo de consulta de sesión produce 500 y no revela el mensaje sensible',async context=>{
  replaceFind(context,async()=>{throw new Error('password=secreto');});
  const logs=[];context.mock.method(console,'error',entry=>logs.push(entry));
  const result=await invoke(jwt.sign({userId:1},process.env.JWT_SECRET));
  assert.equal(result.status,500);
  assert.deepEqual(result.body,{error:'Error interno del servidor'});
  assert(!logs.join().includes('secreto'));
});
