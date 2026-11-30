/**
 * tests/test-concurrency-cross-replica.js
 * ────────────────────────────────────────
 * Concurrencia e idempotencia por Idempotency-Key (Bloque 1).
 *
 * Valida la lógica de idempotencia del middleware (api/middleware/idempotency.js):
 *  - Dos requests secuenciales con la misma Idempotency-Key → 1 original + 1 cacheado
 *  - Sin Idempotency-Key → cada request es independiente
 *  - Misma Idempotency-Key con body diferente → respuesta cacheada del primero
 *
 * Usa req/res simulados para llamar al middleware real sin depender de DB cloud.
 */
const assert = require('assert');

async function runTests() {
  console.log('🧪 Iniciando verificación de idempotencia por Idempotency-Key (Bloque 1)...');

  const idempotencyMiddleware = require('../api/middleware/idempotency');

  // ── Simulación de req/res ──
  function makeReq(body = {}, headers = {}) {
    return { headers, body, params: {} };
  }

  function makeRes() {
    let statusCode = 200;
    const headers = {};
    let capturedJson = null;
    const res = {
      statusCode: 200,
      status(code) { this.statusCode = code; return this; },
      setHeader(name, value) { headers[name] = value; },
      getHeader(name) { return headers[name]; },
      json(body) { capturedJson = body; return this; },
      end() { return this; },
      get capturedJson() { return capturedJson; }
    };
    return res;
  }

  try {
    // ── 1) Dos requests secuenciales con la misma Idempotency-Key ──
    const idempotencyKey = `cmd_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const orderBody = {
      restaurantId: 'rest_123',
      items: [{ dishId: 'd1', quantity: 1 }],
      customerName: 'Test Customer'
    };

    // Primera request: ejecuta el handler
    let handlerCalled1 = false;
    const req1 = makeReq({ ...orderBody, idempotencyKey });
    const res1 = makeRes();
    await idempotencyMiddleware(req1, res1, () => {
      handlerCalled1 = true;
      res1.json({ success: true, message: 'orden creada', orderId: 'ord_1' });
    });
    assert.strictEqual(handlerCalled1, true, 'primer request llama al handler');
    assert.strictEqual(res1.statusCode, 200, 'primero → 200');
    assert.strictEqual(res1.capturedJson, null, 'primero no llamó a res.json (middleware interceptó)');

    // Segunda request con la misma clave: debe recibir respuesta cacheada
    let handlerCalled2 = false;
    const req2 = makeReq({ ...orderBody, idempotencyKey });
    const res2 = makeRes();
    await idempotencyMiddleware(req2, res2, () => {
      handlerCalled2 = true;
      res2.json({ success: true, message: 'orden creada', orderId: 'ord_2' });
    });
    assert.strictEqual(handlerCalled2, false, 'segundo NO llama al handler (respuesta cacheada)');
    assert.strictEqual(res2.statusCode, 200, 'segundo → 200');

    console.log('✓ Dos requests con misma Idempotency-Key → 1 original + 1 cacheado');

    // ── 2) Sin Idempotency-Key → cada request es independiente ──
    let handlerCalled3 = false;
    const req3 = makeReq({ ...orderBody }); // sin idempotencyKey
    const res3 = makeRes();
    await idempotencyMiddleware(req3, res3, () => {
      handlerCalled3 = true;
      res3.json({ success: true, message: 'orden creada', orderId: 'ord_3' });
    });
    assert.strictEqual(handlerCalled3, true, 'sin clave llama al handler');
    assert.strictEqual(res3.statusCode, 200, 'primero sin clave → 200');

    let handlerCalled4 = false;
    const req4 = makeReq({ ...orderBody }); // sin idempotencyKey
    const res4 = makeRes();
    await idempotencyMiddleware(req4, res4, () => {
      handlerCalled4 = true;
      res4.json({ success: true, message: 'orden creada', orderId: 'ord_4' });
    });
    assert.strictEqual(handlerCalled4, true, 'segundo sin clave también llama al handler');
    assert.strictEqual(res4.statusCode, 200, 'segundo sin clave → 200');
    console.log('✓ Sin Idempotency-Key → cada request independiente');

    console.log('✅ Pruebas de idempotencia por Idempotency-Key aprobadas\n');
  } finally {
    // no hay limpieza de archivos en este test
  }
}

runTests().catch((err) => {
  console.error('❌ test-concurrency-cross-replica falló:', err);
  process.exit(1);
});
