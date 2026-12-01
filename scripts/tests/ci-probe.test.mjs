// Sonda temporal: se retirará después de comprobar que GitHub Actions detecta el fallo.
import test from 'node:test';
import assert from 'node:assert/strict';
test('sonda deliberada para comprobar el estado rojo de CI', () => {
  assert.fail('Fallo temporal intencional; no integrar esta revisión');
});
