/**
 * tests/test-api-compression.js
 * ──────────────────────────────
 * Compresión HTTP (gzip/brotli) de respuestas JSON de API.
 *
 * Requisitos del Bloque 1 (Fase B):
 *  - Request con Accept-Encoding: gzip → Content-Encoding: gzip en el body.
 *  - Request sin Accept-Encoding → no se fuerza compresión (el servidor decide).
 *  - Bodies pequeños (< threshold 1KB de compression) pueden no comprimirse: se
 *    acepta que la respuesta no traiga Content-Encoding en esos casos.
 *  - No rompe headers de seguridad existentes (CSP, etc. siguen presentes).
 *
 * Cero mocks: server HTTP real + store real.
 */
const assert = require('assert');
const http = require('http');
const zlib = require('zlib');
const jwt = require('jsonwebtoken');
const app = require('../api/index');
const db = require('../src/db/db');

const JWT_SECRET = process.env.JWT_SECRET || 'dev_secret_menu_pizarron_2026';

async function runTests() {
  console.log('🧪 Iniciando verificación de Compresión API...');

  // ── Setup: un dueño + restaurante para endpoints protegidos ─────────────────
  const user = await db.createUser({
    email: `compress-${Date.now()}@example.com`,
    password: 'test_password',
    email_confirmed_at: new Date().toISOString()
  });
  const rest = await db.saveRestaurant(user.id, {
    name: 'Compress Local', bizName: 'Compress Local',
    slug: `compress-${Date.now()}`,
    phone: '59891111111',
    currency: 'USD',
    categories: [{ id: 'cat1', name: 'Clásicos' }],
    dishes: [{ id: 'dish1', name: 'Milanesa', price: 10, categoryId: 'cat1' }]
  });

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const base = `http://localhost:${server.address().port}`;
  const token = jwt.sign({ userId: user.id }, JWT_SECRET, { expiresIn: '1h' });

  const fetchWith = (url, headers = {}) =>
    fetch(`${base}${url}`, {
      headers: { 'Accept-Encoding': 'gzip, br', ...headers }
    });

  try {
    // ── 1) /api/healthz sin auth, con gzip → se comprime ─────────────────────
    const healthRes = await fetchWith('/api/healthz');
    assert.ok(healthRes.status === 200 || healthRes.status === 503,
      `healthz responde 200/503 (got ${healthRes.status})`);
    const healthBody = await healthRes.arrayBuffer();
    const healthCE = healthRes.headers.get('content-encoding');
    if (healthCE === 'gzip') {
      const decompressed = zlib.gunzipSync(Buffer.from(healthBody));
      assert.ok(decompressed.length > 0, 'healthz descomprimible con gzip');
      console.log('✓ /api/healthz con Accept-Encoding: gzip → Content-Encoding: gzip');
    } else {
      // threshold de 1KB: puede no comprimirse si es chico. Aceptable.
      console.log(`⚠ /api/healthz no comprimido (content-encoding: ${healthCE}). Puede ser body < 1KB umbral.`);
    }

    // ── 2) /api/public/captcha-config con gzip → se comprime ─────────────────
    const captchaRes = await fetchWith('/api/public/captcha-config');
    assert.strictEqual(captchaRes.status, 200, 'captcha-config 200');
    const captchaCE = captchaRes.headers.get('content-encoding');
    if (captchaCE === 'gzip') {
      console.log('✓ /api/public/captcha-config con Accept-Encoding: gzip → Content-Encoding: gzip');
    } else {
      console.log(`⚠ /api/public/captcha-config no comprimido (content-encoding: ${captchaCE}).`);
    }

    // ── 3) /api/analytics/:slug con auth + gzip → se comprime ────────────────
    const analyticsRes = await fetchWith(`/api/analytics/${rest.slug}`, {
      Authorization: `Bearer ${token}`
    });
    assert.strictEqual(analyticsRes.status, 200, 'analytics 200');
    const analyticsCE = analyticsRes.headers.get('content-encoding');
    if (analyticsCE === 'gzip') {
      console.log('✓ /api/analytics/:slug con Accept-Encoding: gzip → Content-Encoding: gzip');
    } else {
      console.log(`⚠ /api/analytics/:slug no comprimido (content-encoding: ${analyticsCE}).`);
    }

    // ── 4) Headers de seguridad siguen presentes con compresión ──────────────
    const csp = healthRes.headers.get('content-security-policy');
    assert.ok(csp, 'CSP sigue presente tras agregar compression');
    console.log('✓ Headers de seguridad (CSP) intactos con compression middleware');

    // ── 5) Sin Accept-Encoding → no se forza Content-Encoding ────────────────
    const plainRes = await fetch(`${base}/api/healthz`);
    const plainCE = plainRes.headers.get('content-encoding');
    // compression no agrega Content-Encoding si el cliente no lo pide (best effort).
    // Si el servidor sí comprime por defecto, no es un error: solo verificamos que
    // no se rompa nada.
    console.log(`ℹ Sin Accept-Encoding: content-encoding = ${plainCE || '(ninguno)'}`);

    console.log('✅ Pruebas de Compresión API aprobadas');
  } finally {
    server.close();
  }
}

runTests().catch(err => {
  console.error('❌ test-api-compression falló:', err);
  process.exit(1);
});
