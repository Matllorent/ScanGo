/**
 * tests/test-optimistic-ui.js
 * ─────────────────────────────
 * Optimistic UI con rollback ante conflictos 409 (Bloque 4).
 *
 * Valida el comportamiento del servidor ante flujos de concurrencia optimista
 * en POST /api/studio/save:
 *  - Primer save sin versión → 200 (cliente legacy o primera vez)
 *  - Otro cliente guarda → el server actualiza su versión (updatedAt)
 *  - Save con versión vieja → 409 MENU_CONCURRENCY_CONFLICT con currentUpdatedAt
 *  - Misma versión vieja repetida → 409 (el cliente agota sus 3 reintentos y hace rollback)
 *  - Sobrescribir con currentUpdatedAt → 200 (el dueño eligió sobrescribir)
 *  - Cliente legacy sin versión → 200 (nunca choca)
 *
 * Cero mocks: server HTTP real + store real (JSON local). Las mutaciones de
 * data/* las aísla scripts/test-data-guard.js.
 */
const assert = require('assert');
const http = require('http');
const jwt = require('jsonwebtoken');
const app = require('../api/index');
const db = require('../src/db/db');

const SECRET = process.env.JWT_SECRET || 'dev_secret_menu_pizarron_2026';

async function runTests() {
  console.log('🧪 Iniciando verificación de Optimistic UI + rollback ante 409 (Bloque 4)...');

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const { port } = server.address();
  const base = `http://localhost:${port}`;
  const postJson = (url, body, headers = { 'Content-Type': 'application/json' }) =>
    fetch(`${base}${url}`, { method: 'POST', headers, body: JSON.stringify(body) });

  try {
    // ── Setup: usuario + restaurante ────────────────────────────────────────
    const user = await db.createUser({
      email: `optimistic-ui-${Date.now()}@example.com`,
      password: 'test_password',
      email_confirmed_at: new Date().toISOString()
    });
    const restaurant = await db.saveRestaurant(user.id, {
      name: 'Optimistic Bistro',
      bizName: 'Optimistic Bistro',
      slug: `optimistic-${Date.now()}`,
      dishes: [{ id: 'd1', name: 'Tarta de la casa', price: 42 }]
    });
    const token = jwt.sign({ userId: user.id, email: user.email }, SECRET, { expiresIn: '5m' });
    const authJson = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

    // ── 1) Primer save sin versión → 200 (cliente legacy / primera vez) ──
    const r1 = await postJson('/api/studio/save', {
      data: { name: 'Optimistic Bistro v1', bizName: 'Optimistic Bistro' }
    }, authJson);
    assert.strictEqual(r1.status, 200, 'primer save sin versión → 200');
    const serverUpdatedAt1 = (await r1.json()).restaurant.updatedAt;
    assert.ok(serverUpdatedAt1, 'el server devuelve updatedAt tras el primer save');

    // ── 2) Otro cliente guarda (directo en DB, sin HTTP para no consumir rate-limiter) ──
    const updatedByOther = await db.saveRestaurant(user.id, {
      ...restaurant,
      name: 'Optimistic Bistro v2 (otro cliente)'
    });
    const serverUpdatedAt2 = updatedByOther.updatedAt;
    assert.ok(serverUpdatedAt2, 'el server tiene una versión más nueva tras el otro cliente');
    assert.ok(new Date(serverUpdatedAt2).getTime() >= new Date(serverUpdatedAt1).getTime(),
      'la versión del server avanzó');

    // ── 3) Save con versión vieja → 409 (conflicto de concurrencia) ──
    const stale = serverUpdatedAt1; // versión que el primer cliente vio antes
    const r3 = await postJson('/api/studio/save', {
      data: { name: 'Optimistic Bistro v3', updatedAt: stale }
    }, authJson);
    assert.strictEqual(r3.status, 409, 'versión vieja → 409 (no last-write-wins silencioso)');
    const conflict = await r3.json();
    assert.strictEqual(conflict.code, 'MENU_CONCURRENCY_CONFLICT');
    assert.strictEqual(conflict.currentUpdatedAt, serverUpdatedAt2,
      'el 409 informa la versión vigente del server');

    // ── 4) Misma versión vieja repetida → 409 (cliente agota reintentos) ──
    const r4 = await postJson('/api/studio/save', {
      data: { name: 'Optimistic Bistro v4', updatedAt: stale }
    }, authJson);
    assert.strictEqual(r4.status, 409, 'versión vieja repetida → 409 (cliente agota reintentos → rollback)');

    // ── 5) Sobrescribir con currentUpdatedAt → 200 (el dueño acepta) ──
    const r5 = await postJson('/api/studio/save', {
      data: { name: 'Optimistic Bistro v5', updatedAt: conflict.currentUpdatedAt }
    }, authJson);
    assert.strictEqual(r5.status, 200, 'sobrescribir con versión vigente → 200');

    // ── 6) Cliente legacy sin versión → 200 (nunca choca) ──
    const r6 = await postJson('/api/studio/save', {
      data: { name: 'Optimistic Bistro v6' }
    }, authJson);
    assert.strictEqual(r6.status, 200, 'cliente sin versión (legacy) → 200 (nunca choca)');

    console.log('✓ Optimistic UI + rollback ante 409: flujo completo verificado');

  } catch (err) {
    console.error('❌ test-optimistic-ui falló:', err.message);
    process.exit(1);
  } finally {
    server.close();
  }
}

runTests().catch(err => {
  console.error('❌ test-optimistic-ui falló:', err);
  process.exit(1);
});
