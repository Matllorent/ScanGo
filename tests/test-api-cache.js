/**
 * tests/test-api-cache.js
 * ───────────────────────
 * Headers Cache-Control coherentes en endpoints de lectura (Bloque 1).
 *
 * Requisitos del Bloque 1 (Fase B):
 *  - /api/healthz → Cache-Control: no-cache (uptime check necesita latencia real).
 *  - /api/orders/track/:token → Cache-Control: private, max-age=30 (estado del
 *    pedido cambia; no cache compartido).
 *  - /api/discover/feed → Cache-Control público (ya existente en la ruta).
 *  - /api/menu/:slug mantiene su s-maxage=30 (no se toca, solo se verifica).
 *
 * Cero mocks: server HTTP real + store real.
 */
const assert = require('assert');
const http = require('http');
const jwt = require('jsonwebtoken');
const app = require('../api/index');
const db = require('../src/db/db');

const JWT_SECRET = process.env.JWT_SECRET || 'dev_secret_menu_pizarron_2026';

async function runTests() {
  console.log('🧪 Iniciando verificación de Cache-Control API...');

  // ── Setup: un dueño + restaurante ───────────────────────────────────────────
  const user = await db.createUser({
    email: `cache-${Date.now()}@example.com`,
    password: 'test_password',
    email_confirmed_at: new Date().toISOString()
  });
  const rest = await db.saveRestaurant(user.id, {
    name: 'Cache Local', bizName: 'Cache Local',
    slug: `cache-${Date.now()}`,
    phone: '59891111111',
    currency: 'USD',
    categories: [{ id: 'cat1', name: 'Clásicos' }],
    dishes: [{ id: 'dish1', name: 'Milanesa', price: 10, categoryId: 'cat1' }]
  });

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const base = `http://localhost:${server.address().port}`;
  const token = jwt.sign({ userId: user.id }, JWT_SECRET, { expiresIn: '1h' });

  try {
    // ── 1) /api/healthz → no-cache ────────────────────────────────────────────
    const healthRes = await fetch(`${base}/api/healthz`);
    assert.strictEqual(healthRes.status, 200, 'healthz 200');
    assert.strictEqual(healthRes.headers.get('cache-control'), 'no-cache',
      `healthz debe ser no-cache (got: ${healthRes.headers.get('cache-control')})`);
    console.log('✓ /api/healthz → Cache-Control: no-cache');

    // ── 2) /api/orders/track/:token → private, max-age=30 ─────────────────────
    const tokenRes = await fetch(`${base}/api/orders/track/token-inexistente-xyz`);
    // token inválido → 404, pero aún así debe llevar el header de cache privado
    const trackCC = tokenRes.headers.get('cache-control');
    assert.strictEqual(trackCC, 'private, max-age=30',
      `track/:token debe ser private, max-age=30 (got: ${trackCC})`);
    console.log('✓ /api/orders/track/:token → Cache-Control: private, max-age=30');

    // ── 3) /api/discover/feed → público ───────────────────────────────────────
    const feedRes = await fetch(`${base}/api/discover/feed`);
    assert.strictEqual(feedRes.status, 200, 'feed 200');
    const feedCC = feedRes.headers.get('cache-control');
    assert.ok(feedCC && feedCC.includes('public'),
      `feed debe ser público (got: ${feedCC})`);
    console.log(`✓ /api/discover/feed → Cache-Control: ${feedCC}`);

    // ── 4) /api/menu/:slug mantiene s-maxage=30 (no regresión) ────────────────
    const menuRes = await fetch(`${base}/api/menu/${rest.slug}`);
    assert.strictEqual(menuRes.status, 200, 'menu 200');
    const menuCC = menuRes.headers.get('cache-control');
    assert.ok(menuCC && menuCC.includes('s-maxage=30'),
      `menu debe mantener s-maxage=30 (got: ${menuCC})`);
    console.log(`✓ /api/menu/:slug → Cache-Control: ${menuCC}`);

    console.log('✅ Pruebas de Cache-Control API aprobadas');
  } finally {
    server.close();
  }
}

runTests().catch(err => {
  console.error('❌ test-api-cache falló:', err);
  process.exit(1);
});
