import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const {registerSchema,loginSchema,createJobSchema,updateJobSchema} = require('../../backend/dist/lib/validation.js');

test('registro y acceso comparten la normalización de correo sin alterar contraseña', () => {
  const input={email:'  Ana@Example.test  ',password:' Clave con espacios '};
  assert.equal(registerSchema.parse(input).email,'ana@example.test');
  assert.equal(loginSchema.parse(input).email,'ana@example.test');
  assert.equal(loginSchema.parse(input).password,input.password);
});
for (const date of ['2024-02-29','2000-02-29','2026-01-31','0001-01-01','9999-12-31']) {
  test(`acepta fecha de calendario ${date}`, () => {
    const parsed=createJobSchema.parse({title:'Puesto',company:'Empresa',appliedAt:date});
    assert.equal(parsed.appliedAt.toISOString().slice(0,10),date);
  });
}
for (const date of ['2026-02-30','2026-02-29','1900-02-29','2026-04-31','2026-13-01','0000-01-01','ayer','2026-01-01T00:00:00Z']) {
  test(`rechaza fecha imposible o formato inválido ${date}`, () => {
    const result=updateJobSchema.safeParse({appliedAt:date});
    assert.equal(result.success,false);
    assert(result.error.issues.some(issue=>issue.message.includes('fecha de postulación')));
  });
}
