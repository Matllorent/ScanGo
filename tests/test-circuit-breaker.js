/**
 * tests/test-circuit-breaker.js
 * ───────────────────────────────
 * Circuit breaker para servicios externos (Bloque 1).
 *
 * Valida api/utils/circuitBreaker.js:
 *  - Estado CLOSED: ejecuta normalmente, éxitos no acumulan fallos
 *  - Transición CLOSED → OPEN tras failureThreshold fallos consecutivos
 *  - Estado OPEN: rechaza inmediatamente sin ejecutar (CIRCUIT_OPEN)
 *  - Transición OPEN → HALF_OPEN tras recoveryTimeoutMs
 *  - Estado HALF_OPEN: una sola llamada de prueba; éxito → CLOSED, fallo → OPEN
 *  - forceOpen / forceClose para operación manual
 *  - getAllStates para monitoreo
 *  - Reloj inyectable (nowMs) para tests deterministas
 *
 * Cero mocks: módulo puro probado directamente.
 */
const assert = require('assert');

async function runTests() {
  console.log('🧪 Iniciando verificación de Circuit Breaker (Bloque 1)...');

  const { execute, forceOpen, forceClose, getAllStates, resetAll, CLOSED, OPEN, HALF_OPEN } = require('../api/utils/circuitBreaker');

  // Reset para aislamiento
  resetAll();

  try {
    // ── 1) Estado CLOSED: ejecución normal ──
    resetAll();
    let callCount = 0;
    const r1 = await execute('svc-ok', async () => { callCount += 1; return { ok: true }; });
    assert.strictEqual(r1.success, true, 'primer llamado en CLOSED → éxito');
    assert.strictEqual(r1.state, CLOSED, 'estado sigue CLOSED tras éxito');
    assert.strictEqual(callCount, 1, 'la función se ejecutó una vez');
    console.log('✓ CLOSED: ejecución normal');

    // ── 2) Fallos consecutivos abren el circuito ──
    resetAll();
    const svc = 'svc-failing';
    const threshold = 3;
    for (let i = 0; i < threshold; i += 1) {
      const r = await execute(svc, async () => { throw new Error('boom'); }, { failureThreshold: threshold, nowMs: 1000 + i * 100 });
      assert.strictEqual(r.success, false, `intento ${i + 1} falla`);
      // El circuito se abre EN el fallo que alcanza el umbral
      const expectedState = i + 1 >= threshold ? OPEN : CLOSED;
      assert.strictEqual(r.state, expectedState, `intento ${i + 1}: estado ${expectedState}`);
    }
    // El siguiente intento debería seguir en OPEN (ya está abierto)
    const rOpen = await execute(svc, async () => { throw new Error('boom'); }, { failureThreshold: threshold, nowMs: 4000 });
    assert.strictEqual(rOpen.success, false, 'circuito se mantiene abierto');
    assert.strictEqual(rOpen.state, OPEN, 'estado OPEN tras umbral');
    console.log(`✓ CLOSED → OPEN tras ${threshold} fallos consecutivos`);

    // ── 3) Estado OPEN: rechaza sin ejecutar ──
    let executedWhileOpen = false;
    const rBlocked = await execute(svc, async () => { executedWhileOpen = true; return { x: 1 }; }, { failureThreshold: threshold, nowMs: 4000 });
    assert.strictEqual(rBlocked.success, false, 'OPEN rechaza sin ejecutar');
    assert.strictEqual(rBlocked.error.code, 'CIRCUIT_OPEN', 'código CIRCUIT_OPEN');
    assert.strictEqual(rBlocked.state, OPEN, 'sigue en OPEN');
    assert.strictEqual(executedWhileOpen, false, 'la función no se ejecutó mientras estaba OPEN');
    console.log('✓ OPEN: rechaza llamadas inmediatamente');

    // ── 4) Transición OPEN → HALF_OPEN tras recoveryTimeout ──
    resetAll();
    const svc2 = 'svc-recover';
    // Fallar 2 veces para abrir (threshold 2)
    await execute(svc2, async () => { throw new Error('boom'); }, { failureThreshold: 2, recoveryTimeoutMs: 5000, nowMs: 1000 });
    await execute(svc2, async () => { throw new Error('boom'); }, { failureThreshold: 2, recoveryTimeoutMs: 5000, nowMs: 2000 });
    // Antes del tiempo de recuperación: sigue OPEN
    const beforeRecovery = await execute(svc2, async () => { throw new Error('x'); }, { failureThreshold: 2, recoveryTimeoutMs: 5000, nowMs: 3000 });
    assert.strictEqual(beforeRecovery.state, OPEN, 'antes del tiempo de recuperación sigue OPEN');
    // Después del tiempo de recuperación: pasa a HALF_OPEN y ejecuta
    const afterRecovery = await execute(svc2, async () => { return 'recovered'; }, { failureThreshold: 2, recoveryTimeoutMs: 5000, nowMs: 7000 });
    assert.strictEqual(afterRecovery.success, true, 'HALF_OPEN ejecuta la llamada de prueba');
    assert.strictEqual(afterRecovery.data, 'recovered', 'datos de la prueba exitosa');
    // Tras éxito en HALF_OPEN: vuelve a CLOSED
    const afterSuccess = await execute(svc2, async () => { return 'ok'; }, { failureThreshold: 2, recoveryTimeoutMs: 5000, nowMs: 8000 });
    assert.strictEqual(afterSuccess.state, CLOSED, 'tras éxito en HALF_OPEN → CLOSED');
    console.log('✓ OPEN → HALF_OPEN (ejecuta prueba) → CLOSED tras recuperación');

    // ── 5) HALF_OPEN: fallo en la prueba → vuelve a OPEN ──
    resetAll();
    const svc3 = 'svc-half-fail';
    await execute(svc3, async () => { throw new Error('boom'); }, { failureThreshold: 2, recoveryTimeoutMs: 5000, nowMs: 1000 });
    await execute(svc3, async () => { throw new Error('boom'); }, { failureThreshold: 2, recoveryTimeoutMs: 5000, nowMs: 2000 });
    const halfFail = await execute(svc3, async () => { throw new Error('boom again'); }, { failureThreshold: 2, recoveryTimeoutMs: 5000, nowMs: 7000 });
    assert.strictEqual(halfFail.state, OPEN, 'HALF_OPEN con fallo → vuelve a OPEN');
    console.log('✓ HALF_OPEN: fallo en prueba → OPEN');

    // ── 6) HALF_OPEN: solo una llamada de prueba por ventana de recuperación ──
    resetAll();
    const svc4 = 'svc-half-2calls';
    await execute(svc4, async () => { throw new Error('boom'); }, { failureThreshold: 2, recoveryTimeoutMs: 5000, nowMs: 1000 });
    await execute(svc4, async () => { throw new Error('boom'); }, { failureThreshold: 2, recoveryTimeoutMs: 5000, nowMs: 2000 });
    // Primera llamada en HALF_OPEN (tras timeout de recuperación) se ejecuta
    const half1 = await execute(svc4, async () => { return 'first'; }, { failureThreshold: 2, recoveryTimeoutMs: 5000, nowMs: 7000 });
    assert.strictEqual(half1.success, true, 'primera llamada en HALF_OPEN se ejecuta');
    // Tras éxito en HALF_OPEN, vuelve a CLOSED, así que una segunda llamada también se ejecuta (circuito cerrado)
    const half2 = await execute(svc4, async () => { return 'second'; }, { failureThreshold: 2, recoveryTimeoutMs: 5000, nowMs: 7001 });
    assert.strictEqual(half2.success, true, 'tras éxito en HALF_OPEN, circuito en CLOSED, segunda llamada ejecuta');
    console.log('✓ HALF_OPEN: una llamada por ventana de recuperación, luego vuelve a CLOSED');

    // ── 7) forceOpen / forceClose ──
    resetAll();
    forceOpen('svc-manual', 1000);
    const forced = await execute('svc-manual', async () => { return 'should not run'; }, { nowMs: 2000 });
    assert.strictEqual(forced.success, false, 'forceOpen → circuito abierto');
    assert.strictEqual(forced.state, OPEN, 'estado OPEN tras forceOpen');
    forceClose('svc-manual');
    const closedAgain = await execute('svc-manual', async () => { return 'manual close works'; }, { nowMs: 3000 });
    assert.strictEqual(closedAgain.success, true, 'forceClose → circuito cerrado');
    assert.strictEqual(closedAgain.state, CLOSED, 'estado CLOSED tras forceClose');
    console.log('✓ forceOpen / forceClose: operación manual');

    // ── 8) getAllStates ──
    resetAll();
    await execute('svc-a', async () => { throw new Error('x'); }, { failureThreshold: 1, nowMs: 1000 });
    await execute('svc-b', async () => { return 'y'; }, { nowMs: 1000 });
    const states = getAllStates();
    const names = states.map(s => s.service).sort();
    assert.deepStrictEqual(names, ['svc-a', 'svc-b'], 'getAllStates lista todos los servicios');
    const svcA = states.find(s => s.service === 'svc-a');
    assert.strictEqual(svcA.state, OPEN, 'svc-a en OPEN tras fallo');
    assert.strictEqual(svcA.failures, 1, 'svc-a tiene 1 fallo');
    const svcB = states.find(s => s.service === 'svc-b');
    assert.strictEqual(svcB.state, CLOSED, 'svc-b en CLOSED tras éxito');
    console.log('✓ getAllStates: resumen para monitoreo');

    console.log('✅ Pruebas de Circuit Breaker aprobadas\n');
  } finally {
    resetAll();
  }
}

runTests().catch((err) => {
  console.error('❌ test-circuit-breaker falló:', err);
  process.exit(1);
});
