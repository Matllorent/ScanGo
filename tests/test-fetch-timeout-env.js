/**
 * tests/test-fetch-timeout-env.js
 * ─────────────────────────────────
 * Timeouts configurables por variable de entorno (Bloque 1).
 *
 * Valida api/utils/fetchWithTimeout.js:
 *  - DEFAULT_TIMEOUT_MS lee FETCH_TIMEOUT_MS del entorno
 *  - Sin FETCH_TIMEOUT_MS → 15000 ms por defecto
 *  - Con FETCH_TIMEOUT_MS=100 → proveedor colgado aborta en ~100ms
 *  - El caller puede sobreescribir pasando timeoutMs explícito
 *
 * Cero mocks: server HTTP real.
 */
const assert = require('assert');
const http = require('http');

async function runTests() {
  console.log('🧪 Iniciando verificación de timeouts por entorno (Bloque 1)...');

  const originalFetchTimeoutMs = process.env.FETCH_TIMEOUT_MS;
  const { fetchWithTimeout, DEFAULT_TIMEOUT_MS } = require('../api/utils/fetchWithTimeout');

  try {
    // ── 1) DEFAULT_TIMEOUT_MS lee FETCH_TIMEOUT_MS del entorno ──
    delete process.env.FETCH_TIMEOUT_MS;
    // Re-require para recargar el módulo con el nuevo env
    delete require.cache[require.resolve('../api/utils/fetchWithTimeout')];
    const mod1 = require('../api/utils/fetchWithTimeout');
    assert.strictEqual(mod1.DEFAULT_TIMEOUT_MS, 15000, 'default 15000 sin env');
    console.log('✓ DEFAULT_TIMEOUT_MS = 15000 sin FETCH_TIMEOUT_MS');

    // ── 2) Con FETCH_TIMEOUT_MS=100 ──
    process.env.FETCH_TIMEOUT_MS = '100';
    delete require.cache[require.resolve('../api/utils/fetchWithTimeout')];
    const mod2 = require('../api/utils/fetchWithTimeout');
    assert.strictEqual(mod2.DEFAULT_TIMEOUT_MS, 100, 'DEFAULT_TIMEOUT_MS = 100 con env');
    console.log('✓ DEFAULT_TIMEOUT_MS respeta FETCH_TIMEOUT_MS');

    // ── 3) Proveedor colgado aborta rápido con el timeout del env ──
    const hangServer = http.createServer(() => { /* acepta y nunca responde */ });
    await new Promise((resolve) => hangServer.listen(0, resolve));
    const port = hangServer.address().port;
    try {
      const t0 = Date.now();
      await assert.rejects(
        mod2.fetchWithTimeout(`http://127.0.0.1:${port}/slow`),
        (err) => err && err.code === 'FETCH_TIMEOUT' && err.name === 'FetchTimeoutError',
        'aborta con FETCH_TIMEOUT'
      );
      const elapsed = Date.now() - t0;
      assert.ok(elapsed < 2000, `abort rápido: ${elapsed}ms < 2000ms`);
      console.log(`✓ Proveedor colgado aborta en ~${elapsed}ms (timeout=${mod2.DEFAULT_TIMEOUT_MS}ms)`);
    } finally {
      if (hangServer.closeAllConnections) hangServer.closeAllConnections();
      await new Promise((r) => hangServer.close(r));
    }

    // ── 4) Caller puede sobreescribir timeoutMs ──
    process.env.FETCH_TIMEOUT_MS = '5000';
    delete require.cache[require.resolve('../api/utils/fetchWithTimeout')];
    const mod3 = require('../api/utils/fetchWithTimeout');
    const hangServer2 = http.createServer(() => { /* acepta y nunca responde */ });
    await new Promise((r) => hangServer2.listen(0, r));
    const hangPort2 = hangServer2.address().port;
    try {
      // timeoutMs explícito de 50ms sobre el env de 5000ms
      const t0 = Date.now();
      await assert.rejects(
        mod3.fetchWithTimeout(`http://127.0.0.1:${hangPort2}/slow`, {}, 50),
        (err) => err && err.code === 'FETCH_TIMEOUT',
        'caller sobreescribe timeoutMs'
      );
      const elapsed = Date.now() - t0;
      assert.ok(elapsed < 1000, `caller timeout respetado: ${elapsed}ms`);
      console.log('✓ Caller puede sobreescribir timeoutMs');
    } finally {
      if (hangServer2.closeAllConnections) hangServer2.closeAllConnections();
      await new Promise((r) => hangServer2.close(r));
    }

    // ── 5) Proveedor sano responde dentro del timeout ──
    process.env.FETCH_TIMEOUT_MS = '5000';
    delete require.cache[require.resolve('../api/utils/fetchWithTimeout')];
    const mod4 = require('../api/utils/fetchWithTimeout');
    const okServer2 = http.createServer((req, res) => res.end('ok'));
    await new Promise((r) => okServer2.listen(0, r));
    const okPort2 = okServer2.address().port;
    try {
      const res = await mod4.fetchWithTimeout(`http://127.0.0.1:${okPort2}/`);
      assert.strictEqual(res.status, 200, 'respuesta 200');
      const text = await res.text();
      assert.strictEqual(text, 'ok', 'cuerpo correcto');
      console.log('✓ Proveedor sano responde dentro del timeout');
    } finally {
      if (okServer2.closeAllConnections) okServer2.closeAllConnections();
      await new Promise((r) => okServer2.close(r));
    }

    console.log('✅ Pruebas de timeouts por entorno aprobadas\n');
  } finally {
    // Restaurar env original
    if (originalFetchTimeoutMs === undefined) {
      delete process.env.FETCH_TIMEOUT_MS;
    } else {
      process.env.FETCH_TIMEOUT_MS = originalFetchTimeoutMs;
    }
    // Limpiar caché del módulo para no afectar otros tests
    delete require.cache[require.resolve('../api/utils/fetchWithTimeout')];
  }
}

runTests().catch((err) => {
  console.error('❌ test-fetch-timeout-env falló:', err);
  process.exit(1);
});
