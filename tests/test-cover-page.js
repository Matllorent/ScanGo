/**
 * tests/test-cover-page.js
 * ────────────────────────
 * Portada de Restaurante (coverPage) — nivel de producción.
 *
 * Cero mocks: utilidades puras + server HTTP real + store real (JSON local).
 * Las mutaciones de data/* las aísla scripts/test-data-guard.js.
 *
 * Cubre:
 *  - Utilidad pura: sanitizeCoverPage, isCoverPagePublishable, resolveCoverPage,
 *    buildCoverPageViewModel, resolveCoverImage, resolveCtaUrl, resolveWhatsappHref
 *  - GET /r/:slug → 200 HTML con portada si está activa; redirect 302 a /m/:slug si no
 *  - GET /r/:slug?mesa= → redirect 302 (saltar portada)
 *  - GET /api/cover-page/:slug → 200 JSON / 404 si no hay portada
 *  - GET/PATCH/DELETE /api/studio/cover-page → Studio (auth requerido)
 *  - PATCH rechaza si no es publicable (400 COVER_NOT_PUBLISHABLE)
 *  - PATCH rechaza sin suscripción activa (403 SUBSCRIPTION_REQUIRED)
 */

const assert = require('assert');
const http = require('http');
const jwt = require('jsonwebtoken');
const db = require('../src/db/db');
const {
  sanitizeCoverPage,
  isCoverPagePublishable,
  resolveCoverPage,
  buildCoverPageViewModel,
  resolveCoverImage,
  resolveCtaUrl,
  resolveWhatsappHref,
  MAX_SLOGAN_LEN
} = require('../api/utils/coverPage');

const JWT_SECRET = process.env.JWT_SECRET || 'dev_secret_menu_pizarron_2026';

async function runTests() {
  console.log('🧪 Iniciando verificación de Portada de Restaurante (coverPage) ...');

  // ═══════════════════════════════════════════════════════════════════════════
  // 1) Utilidades puras (no requieren server ni Supabase)
  // ═══════════════════════════════════════════════════════════════════════════
  console.log('   ▸ utilidades puras ...');

  // sanitizeCoverPage
  const dirty = {
    enabled: 'yes',
    coverImage: '  https://ok.com/img.jpg  ',
    slogan: 'A'.repeat(200),
    story: '  Historia  ',
    values: ['Tradición', 'tradición', 'Calidad', '', 'A'.repeat(100)],
    noindex: 'no',
    ctaText: '  Pedir ya  ',
    ctaUrl: 'javascript:alert(1)',
    showHours: false,
    showWhatsApp: true,
    showLocations: false
  };
  const clean = sanitizeCoverPage(dirty);
  assert.strictEqual(clean.enabled, true, 'enabled booleano');
  assert.strictEqual(clean.coverImage, 'https://ok.com/img.jpg', 'coverImage trim');
  assert.strictEqual(clean.slogan.length, MAX_SLOGAN_LEN, 'slogan truncado');
  assert.strictEqual(clean.story, 'Historia', 'story trim');
  assert.strictEqual(clean.values.length, 2, 'values dedupe+max3');
  assert.strictEqual(clean.values[0], 'Tradición', 'values primera grafía');
  assert.strictEqual(clean.values[1], 'Calidad', 'values segunda');
  assert.strictEqual(clean.noindex, false, 'noindex booleano');
  assert.strictEqual(clean.ctaText, 'Pedir ya', 'ctaText trim');
  assert.strictEqual(clean.ctaUrl, '', 'ctaUrl javascript→vacío');
  assert.strictEqual(clean.showHours, false, 'showHours false');
  assert.strictEqual(clean.showLocations, false, 'showLocations false');

  assert.deepStrictEqual(sanitizeCoverPage(null), {}, 'null → {}');
  assert.deepStrictEqual(sanitizeCoverPage('texto'), {}, 'string → {}');
  assert.deepStrictEqual(sanitizeCoverPage(42), {}, 'número → {}');

  // isCoverPagePublishable
  assert.strictEqual(isCoverPagePublishable(null), false, 'null no publicable');
  assert.strictEqual(isCoverPagePublishable(undefined), false, 'undefined no publicable');
  assert.strictEqual(isCoverPagePublishable({ enabled: false }), false, 'enabled=false no publicable');
  assert.strictEqual(isCoverPagePublishable({ enabled: true, coverImage: '', slogan: 'x' }), false, 'sin imagen no publicable');
  assert.strictEqual(isCoverPagePublishable({ enabled: true, coverImage: 'img.jpg', slogan: '', story: '' }), false, 'sin slogan ni historia no publicable');
  assert.strictEqual(isCoverPagePublishable({ enabled: true, coverImage: 'img.jpg', slogan: 'x' }), true, 'con imagen+slogan publicable');
  assert.strictEqual(isCoverPagePublishable({ enabled: true, coverImage: 'img.jpg', story: 'x' }), true, 'con imagen+historia publicable');

  // resolveCoverPage
  assert.strictEqual(resolveCoverPage({ name: 'Sin portada', slug: 'no-cover' }), null, 'sin coverPage → null');
  assert.strictEqual(resolveCoverPage(null), null, 'null → null');
  assert.strictEqual(resolveCoverPage({ profile: { coverPage: { enabled: false } } }), null, 'disabled → null');

  // Setup restaurante con portada activa (objeto en memoria, sin db)
  const rest = {
    id: 'rest_cover_test_1',
    slug: `cover-test-${Date.now()}`,
    name: 'Portada Test Local',
    bizName: 'Portada Test Local',
    phone: '59891111111',
    currency: 'USD',
    theme: 'emerald',
    subscription: { status: 'active', plan: 'starter_monthly' },
    categories: [{ id: 'cat1', name: 'Entradas' }],
    dishes: [{ id: 'dish1', name: 'Milanesa', price: 10, categoryId: 'cat1' }],
    branches: [
      { id: 'b1', name: 'Sucursal Centro', slug: 'centro', address: 'Calle 1 123', phone: '59892222222' }
    ],
    profile: {
      coverPage: {
        enabled: true,
        coverImage: 'https://ejemplo.com/cover.jpg',
        slogan: 'Sabor auténtico desde 1990',
        story: 'Historia de nuestro restaurante familiar.',
        values: ['Tradición', 'Calidad', 'Familiar'],
        noindex: false,
        ctaText: 'Ver menú y pedir',
        ctaUrl: '',
        showHours: true,
        showWhatsApp: true,
        showLocations: true,
        updatedAt: new Date().toISOString()
      }
    }
  };

  const restId = rest.id;
  const token = jwt.sign({ userId: 'user_cover_test', restaurantId: restId }, JWT_SECRET);

  const resolved = resolveCoverPage(rest);
  assert.strictEqual(resolved.enabled, true, 'resolveCoverPage enabled');
  assert.strictEqual(resolved.coverImage, 'https://ejemplo.com/cover.jpg', 'resolveCoverPage coverImage');
  assert.strictEqual(resolved.slogan, 'Sabor auténtico desde 1990', 'resolveCoverPage slogan');
  assert.strictEqual(resolved.values.length, 3, 'resolveCoverPage values');

  const vm = buildCoverPageViewModel(rest);
  assert.ok(vm, 'VM construido');
  assert.strictEqual(vm.slug, rest.slug, 'VM slug');
  assert.strictEqual(vm.restaurantName, 'Portada Test Local', 'VM nombre');
  assert.strictEqual(vm.slogan, 'Sabor auténtico desde 1990', 'VM slogan');
  assert.strictEqual(vm.story, 'Historia de nuestro restaurante familiar.', 'VM story');
  assert.strictEqual(vm.values.length, 3, 'VM values');
  assert.strictEqual(vm.ctaHref, `/m/${rest.slug}`, 'VM ctaHref default /m/:slug');
  assert.strictEqual(vm.skipHref, `/m/${rest.slug}`, 'VM skipHref');
  assert.ok(vm.coverImage, 'VM coverImage');
  assert.strictEqual(vm.whatsappHref, 'https://wa.me/59891111111?text=Hola,%20vi%20tu%20portada%20y%20quiero%20pedir', 'VM whatsappHref');
  assert.strictEqual(vm.locations.length, 1, 'VM locations');
  assert.strictEqual(vm.locations[0].menuHref, `/m/${rest.slug}?branch=centro`, 'VM location menuHref');
  assert.strictEqual(vm.canonical, `/m/${rest.slug}`, 'VM canonical');
  assert.ok(vm.title.includes('Portada'), 'VM título');

  // VM no publicable → null
  const restNoPublish = {
    ...rest,
    profile: { ...rest.profile, coverPage: { ...rest.profile.coverPage, coverImage: '' } }
  };
  assert.strictEqual(buildCoverPageViewModel(restNoPublish), null, 'VM no publicable → null');

  // resolveCoverImage
  assert.strictEqual(resolveCoverImage({ coverImage: 'https://x.com/img.jpg' }, {}), 'https://x.com/img.jpg', 'coverImage propio');
  assert.strictEqual(resolveCoverImage({}, { bannerUrl: 'https://x.com/banner.jpg' }), 'https://x.com/banner.jpg', 'fallback banner');
  assert.strictEqual(resolveCoverImage({}, { logoUrl: 'https://x.com/logo.png' }), 'https://x.com/logo.png', 'fallback logo');
  assert.strictEqual(resolveCoverImage({}, {}), null, 'sin imagen → null');

  // resolveCtaUrl
  assert.strictEqual(resolveCtaUrl('/m/custom', 'slug'), '/m/custom', 'ctaUrl propia');
  assert.strictEqual(resolveCtaUrl('', 'mi-slug'), '/m/mi-slug', 'ctaUrl vacía → /m/:slug');
  assert.strictEqual(resolveCtaUrl(null, 'otro'), '/m/otro', 'ctaUrl null → /m/:slug');

  // resolveWhatsappHref
  assert.strictEqual(resolveWhatsappHref({ phone: '59891111111' }), 'https://wa.me/59891111111?text=Hola,%20vi%20tu%20portada%20y%20quiero%20pedir', 'whatsapp con phone');
  assert.strictEqual(resolveWhatsappHref({ whatsapp: '59892222222' }), 'https://wa.me/59892222222?text=Hola,%20vi%20tu%20portada%20y%20quiero%20pedir', 'whatsapp con whatsapp');
  assert.strictEqual(resolveWhatsappHref({}), null, 'sin teléfono → null');
  assert.strictEqual(resolveWhatsappHref({ phone: 'abc' }), null, 'teléfono sin dígitos → null');

  console.log('✓ Utilidades puras: sanitize, publishable, resolve, VM, imágenes, CTA, WhatsApp');

  // ════════════════════════════════════════════════════════════════════════════
  // 2) Runtime público (requiere server HTTP + Supabase)
  // ════════════════════════════════════════════════════════════════════════════
  console.log('   ▸ runtime público ...');

  const app = require('../api/index');
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const base = `http://localhost:${server.address().port}`;

  async function req(url, opts = {}) {
    const res = await fetch(`${base}${url}`, {
      method: opts.method || 'GET',
      headers: {
        ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
        ...(opts.headers || {})
      },
      body: opts.body ? JSON.stringify(opts.body) : undefined
    });
    const body = res.headers.get('content-type')?.includes('application/json') ? await res.json() : await res.text();
    return { status: res.status, headers: res.headers, body };
  }

  // Portada activa → 200 HTML
  const resCover = await req(`/r/${rest.slug}`);
  assert.strictEqual(resCover.status, 200, 'GET /r/:slug → 200');
  assert.ok(resCover.body.includes('<html'), 'respuesta es HTML');
  assert.ok(resCover.body.includes('Portada Test Local'), 'HTML contiene nombre');
  assert.ok(resCover.body.includes('Sabor auténtico desde 1990'), 'HTML contiene slogan');
  assert.ok(resCover.body.includes('cover-page'), 'HTML tiene clase cover-page');
  assert.ok(resCover.body.includes('Saltar al menú'), 'HTML tiene skip link');
  assert.ok(resCover.body.includes('Ver menú y pedir'), 'HTML tiene CTA');
  assert.ok(resCover.headers.get('etag'), 'ETag presente');

  // GET /r/:slug sin portada → redirect al menú
  const restSinCover = await db.saveRestaurant(user.id, {
    name: 'Sin Portada',
    bizName: 'Sin Portada',
    slug: `sin-cover-${Date.now()}`,
    phone: '59893333333',
    currency: 'USD',
    subscription: { status: 'active', plan: 'starter_monthly' }
  });
  const resNoCover = await req(`/r/${restSinCover.slug}`);
  assert.strictEqual(resNoCover.status, 302, 'GET /r/:slug sin portada → 302');
  assert.ok(resNoCover.headers.get('location').includes(`/m/${restSinCover.slug}`), 'redirect a /m/:slug');

  // GET /r/:slug?mesa= → redirect (saltar portada)
  const resMesa = await req(`/r/${rest.slug}?mesa=5`);
  assert.strictEqual(resMesa.status, 302, 'GET /r/:slug?mesa= → 302');
  assert.ok(resMesa.headers.get('location').includes(`/m/${rest.slug}?mesa=5`), 'redirect conserva ?mesa=');

  // GET /api/cover-page/:slug → 200 JSON
  const resApi = await req(`/api/cover-page/${rest.slug}`);
  assert.strictEqual(resApi.status, 200, 'GET /api/cover-page/:slug → 200');
  assert.strictEqual(resApi.body.success, true, 'API success=true');
  assert.strictEqual(resApi.body.vm.slug, rest.slug, 'API VM slug');

  // GET /api/cover-page/:slug inexistente → 404
  const resApi404 = await req('/api/cover-page/slug-que-no-existe');
  assert.strictEqual(resApi404.status, 404, 'GET /api/cover-page/:slug inexistente → 404');

  console.log('✓ Runtime público: /r/:slug HTML, redirect sin portada, ?mesa=, /api/cover-page/:slug JSON+404');

  // ════════════════════════════════════════════════════════════════════════════
  // 3) Runtime Studio (requiere auth Bearer JWT)
  // ════════════════════════════════════════════════════════════════════════════
  console.log('   ▸ runtime Studio ...');

  // Anónimo → 401
  const resAnon = await req('/api/studio/cover-page');
  assert.strictEqual(resAnon.status, 401, 'GET anónimo → 401');

  // Dueño autenticado → 200
  const resGet = await req('/api/studio/cover-page', {
    headers: { Authorization: `Bearer ${token}` }
  });
  assert.strictEqual(resGet.status, 200, 'GET dueño → 200');
  assert.strictEqual(resGet.body.success, true, 'Studio success=true');
  assert.strictEqual(resGet.body.coverPage.enabled, true, 'coverPage.enabled');
  assert.strictEqual(resGet.body.publishable, true, 'publishable=true');

  // PATCH válido → 200
  const resPatch = await req('/api/studio/cover-page', {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}` },
    body: {
      enabled: true,
      coverImage: 'https://nueva.com/cover.jpg',
      slogan: 'Nuevo eslogan actualizado',
      story: 'Historia actualizada.',
      values: ['Artesanal', 'Barrio'],
      ctaText: 'Pedir ahora',
      ctaUrl: '/m/promo',
      showHours: false,
      showWhatsApp: false,
      showLocations: false
    }
  });
  assert.strictEqual(resPatch.status, 200, 'PATCH válido → 200');
  assert.strictEqual(resPatch.body.success, true, 'PATCH success=true');
  assert.strictEqual(resPatch.body.coverPage.slogan, 'Nuevo eslogan actualizado', 'PATCH slogan');
  assert.strictEqual(resPatch.body.coverPage.coverImage, 'https://nueva.com/cover.jpg', 'PATCH coverImage');
  assert.strictEqual(resPatch.body.coverPage.values.length, 2, 'PATCH values');

  // PATCH no publishable → 400
  const resPatchNoPublish = await req('/api/studio/cover-page', {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}` },
    body: { enabled: true, coverImage: '', slogan: '', story: '' }
  });
  assert.strictEqual(resPatchNoPublish.status, 400, 'PATCH no publishable → 400');
  assert.strictEqual(resPatchNoPublish.body.code, 'COVER_NOT_PUBLISHABLE', 'código');

  // PATCH sin suscripción → 403
  const restSinSub = await db.saveRestaurant(user.id, {
    name: 'Sin Sub',
    bizName: 'Sin Sub',
    slug: `sin-sub-${Date.now()}`,
    phone: '59894444444',
    currency: 'USD',
    subscription: { status: 'canceled', plan: 'starter_monthly' },
    profile: { coverPage: { enabled: false } }
  });
  const tokenSinSub = jwt.sign({ userId: user.id, restaurantId: restSinSub.id }, JWT_SECRET);
  const resPatchSinSub = await req('/api/studio/cover-page', {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${tokenSinSub}` },
    body: { enabled: true, coverImage: 'https://x.com/img.jpg', slogan: 'x' }
  });
  assert.strictEqual(resPatchSinSub.status, 403, 'PATCH sin subs → 403');
  assert.strictEqual(resPatchSinSub.body.code, 'SUBSCRIPTION_REQUIRED', 'código');

  // DELETE → 200
  const resDelete = await req('/api/studio/cover-page', {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` }
  });
  assert.strictEqual(resDelete.status, 200, 'DELETE → 200');
  assert.strictEqual(resDelete.body.success, true, 'DELETE success=true');

  // Tras DELETE, /r/:slug → redirect (portada desactivada)
  const resAfterDelete = await req(`/r/${rest.slug}`);
  assert.strictEqual(resAfterDelete.status, 302, 'GET /r/:slug tras DELETE → 302');

  server.close();
  console.log('✓ Runtime Studio: GET 200, PATCH 200/400/403, DELETE 200, portada desactivada → redirect');

  console.log('\n🎉 ¡TODAS LAS PRUEBAS DE PORTADA DE RESTAURANTE PASARON AL 100%!');
}

try {
  runTests();
  process.exit(0);
} catch (err) {
  console.error('❌ Falló:', err.message);
  process.exit(1);
}
