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
 *  - Estado abierto/cerrado REAL (computeOpenStatus con huso del dueño),
 *    flags showWhatsApp/showLocations respetados, fallback banner→cover,
 *    WhatsApp solo dígitos, canonical /r/:slug
 *  - Demos por rubro: /r/demo-* sirve la portada de cada demo desde el
 *    catálogo (sin slug demo especial); el legacy demo-restaurante-prueba
 *    redirige a la demo de restaurante
 */

const assert = require('assert');
const fs = require('fs');
const http = require('http');
const path = require('path');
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
    enabled: true,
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
  assert.strictEqual(clean.values.length, 3, 'values dedupe+max3 (dup y vacío afuera, la larga truncada entra)');
  assert.strictEqual(clean.values[0], 'Tradición', 'values primera grafía');
  assert.strictEqual(clean.values[1], 'Calidad', 'values segunda');
  assert.strictEqual(clean.values[2], 'A'.repeat(24), 'values tercera truncada a 24');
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

  // El fixture se persiste en el runtime (abajo): dueño real + restaurante
  // real en el store, porque /r/:slug y el Studio leen de ahí. (La versión
  // anterior nunca lo guardaba y el proceso salía antes del runtime.)
  let user = null;
  let token = null;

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
  assert.strictEqual(vm.canonical, `/r/${rest.slug}`, 'VM canonical = la URL de la portada');
  assert.ok(vm.title.includes('Portada'), 'VM título');
  // Sin horario configurado no se afirma nada (antes decía "Abierto" siempre)
  assert.strictEqual(vm.status, null, 'sin horario → sin badge (null)');
  assert.strictEqual(vm.themeClass, 'theme-emerald', 'VM themeClass desde el tema');

  // Estado REAL: misma decisión que el menú (computeOpenStatus + huso del dueño)
  const restConHorario = {
    ...rest,
    scheduleEnabled: true,
    scheduleActiveHours: '09:00-23:00',
    utcOffsetMinutes: 0,
    profile: { coverPage: { ...rest.profile.coverPage } }
  };
  const vmAbierto = buildCoverPageViewModel(restConHorario, { nowMs: Date.UTC(2025, 0, 1, 12, 0) });
  assert.ok(vmAbierto.status.isOpen === true, 'dentro de horario → abierto');
  assert.strictEqual(vmAbierto.status.reason, 'Abierto ahora', 'badge abierto');
  const vmCerrado = buildCoverPageViewModel(
    { ...restConHorario, scheduleActiveHours: '01:00-02:00', profile: { coverPage: { ...rest.profile.coverPage } } },
    { nowMs: Date.UTC(2025, 0, 1, 12, 0) }
  );
  assert.ok(vmCerrado.status.isOpen === false, 'fuera de horario → cerrado');
  assert.strictEqual(vmCerrado.status.reason, 'Cerrado · 01:00-02:00 hs', 'badge cerrado con franja');
  const vmForceClosed = buildCoverPageViewModel(
    { ...restConHorario, forceClosed: true, profile: { coverPage: { ...rest.profile.coverPage } } },
    { nowMs: Date.UTC(2025, 0, 1, 12, 0) }
  );
  assert.strictEqual(vmForceClosed.status.reason, 'Cerrado por el momento', 'forceClosed gana al horario');

  // Flags del dueño respetados en el VM (antes se ignoraban)
  const vmSinWa = buildCoverPageViewModel({
    ...rest,
    phone: '+598 99 111 111',
    profile: { coverPage: { ...rest.profile.coverPage, showWhatsApp: false, showLocations: false } }
  });
  assert.strictEqual(vmSinWa.whatsappHref, null, 'showWhatsApp=false → sin enlace WA');
  assert.deepStrictEqual(vmSinWa.locations, [], 'showLocations=false → sin sucursales');
  const vmWaDigitos = buildCoverPageViewModel({ ...rest, phone: '+598 99 111 111' });
  assert.strictEqual(vmWaDigitos.whatsappHref, 'https://wa.me/59899111111?text=Hola,%20vi%20tu%20portada%20y%20quiero%20pedir', 'WA solo dígitos (sin +)');

  // Fallback de imagen: sin coverImage propia pero con banner → publicable
  const vmConBanner = buildCoverPageViewModel({
    ...rest,
    bannerUrl: 'https://ejemplo.com/banner.jpg',
    profile: { coverPage: { ...rest.profile.coverPage, coverImage: '' } }
  });
  assert.ok(vmConBanner, 'banner de respaldo → VM válido');
  assert.strictEqual(vmConBanner.coverImage, 'https://ejemplo.com/banner.jpg', 'cover = banner de respaldo');

  // ── Morfología + contenido enriquecido (layout/neón/destacados/countdown) ──
  const vmLayout = (extra) => buildCoverPageViewModel({ ...rest, ...extra, profile: { coverPage: { ...rest.profile.coverPage } } });
  assert.strictEqual(vmLayout({ layout: 'neon', neonCustomColor: '#FF3EA5' }).layoutClass, 'layout-neon', 'layout neón llega al body');
  assert.strictEqual(vmLayout({ layout: 'neon', neonCustomColor: '#FF3EA5' }).neonStyleVars, '--neon:#ff3ea5;--neon-rgb:255,62,165', 'color libre → vars --neon/--neon-rgb');
  assert.strictEqual(vmLayout({ layout: 'neon', neonCustomColor: '', neonAccent: 'cyan' }).neonClass, 'neon-cyan', 'preset neón → clase neon-<clave>');
  assert.strictEqual(vmLayout({ layout: 'basura' }).layoutClass, 'layout-classic', 'layout desconocido → classic');
  assert.strictEqual(vmLayout({ layout: 'stories' }).layoutClass, 'layout-stories', 'stories → layout-stories');

  const vmDest = buildCoverPageViewModel({
    ...rest,
    currency: '$',
    dishes: [
      { id: 'chef1', name: 'Milanesa de la casa', price: 540, is_chef_recommended: true, photoUrl: 'https://x.com/a.jpg', categoryId: 'cat1' },
      { id: 'chef2', name: 'Sin foto', price: 100, isChefSpecial: true, categoryId: 'cat1' },
      { id: 'chef3', name: 'Agotado', price: 100, tags: ['chef_special'], photoUrl: 'https://x.com/b.jpg', outOfStock: true, categoryId: 'cat1' },
      { id: 'free1', name: 'Degustación', price: 0, tags: ['chef_special'], photoUrl: 'https://x.com/c.jpg', categoryId: 'cat1' },
      { id: 'norm1', name: 'Normal', price: 50, photoUrl: 'https://x.com/d.jpg', categoryId: 'cat1' }
    ],
    profile: { coverPage: { ...rest.profile.coverPage } }
  });
  assert.strictEqual(vmDest.highlights.length, 2, 'destacados: solo chef CON foto y disponibles (sin foto/agotado fuera)');
  assert.strictEqual(vmDest.highlights[0].priceLabel, '$ 540', 'precio con moneda del local');
  assert.strictEqual(vmDest.highlights[0].href, `/m/${rest.slug}?dish=chef1`, 'deep-link al plato en el menú');
  assert.strictEqual(vmDest.highlights[1].priceLabel, 'Sin costo', 'precio 0 → Sin costo');

  const restCierre = { ...restConHorario, scheduleActiveHours: '09:00-23:00', profile: { coverPage: { ...rest.profile.coverPage } } };
  assert.strictEqual(buildCoverPageViewModel(restCierre, { nowMs: Date.UTC(2025, 0, 1, 22, 30) }).closingLabel, 'Cierra en 30 min', 'countdown <60 min');
  assert.strictEqual(buildCoverPageViewModel(restCierre, { nowMs: Date.UTC(2025, 0, 1, 12, 0) }).closingLabel, '', 'countdown apagado a ≥60 min');
  assert.strictEqual(buildCoverPageViewModel({ ...restCierre, showClosingCountdown: false, profile: { coverPage: { ...rest.profile.coverPage } } }, { nowMs: Date.UTC(2025, 0, 1, 22, 30) }).closingLabel, '', 'flag del dueño apaga el countdown');

  assert.strictEqual(buildCoverPageViewModel({ ...rest, latitude: -34.9, longitude: -56.19, profile: { coverPage: { ...rest.profile.coverPage } } }).directionsHref,
    'https://www.google.com/maps/dir/?api=1&destination=-34.9%2C-56.19', 'geo exacta → destino coords');
  assert.strictEqual(buildCoverPageViewModel({ ...rest, address: 'Calle 1 123', city: 'Montevideo', profile: { coverPage: { ...rest.profile.coverPage } } }).directionsHref,
    `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent('Calle 1 123, Montevideo')}`, 'sin geo → dirección+ciudad');
  assert.strictEqual(buildCoverPageViewModel(rest).directionsHref, '', 'sin geo ni dirección → sin link (nada inventado)');

  const vmSoc = buildCoverPageViewModel({
    ...rest,
    instagram: '@lo.de.marta',
    facebook: 'javascript:alert(1)',
    tiktok: 'https://tiktok.com/@lomarta',
    x: 'https://x.com/lomarta',
    profile: { coverPage: { ...rest.profile.coverPage } }
  });
  assert.deepStrictEqual(vmSoc.socials.map(s => s.label), ['@lo.de.marta', 'TikTok', 'X'], 'sociales: reglas del menú (handle IG, URLs https)');
  assert.strictEqual(vmSoc.socials[0].href, 'https://instagram.com/lo.de.marta', 'IG sin @ en la URL');

  assert.strictEqual(sanitizeCoverPage({ coverImagePosition: 'javascript:alert(1)' }).coverImagePosition, 'center', 'punto focal: allowlist o center');
  assert.strictEqual(buildCoverPageViewModel({ ...rest, profile: { coverPage: { ...rest.profile.coverPage, coverImagePosition: 'top' } } }).coverImagePosition, 'top', 'punto focal viaja al VM');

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

  // Fixture persistido: dueño + restaurante con portada en el store real.
  user = await db.createUser({
    email: `cover-owner-${Date.now()}@example.com`,
    password: 'test_password',
    email_confirmed_at: new Date().toISOString()
  });
  await db.flushCloudWrites();
  const { id: _omitRestId, ...restData } = rest;
  const savedRest = await db.saveRestaurant(user.id, restData);
  await db.flushCloudWrites();
  // Sin token forjado: la sesión es solo-cookie y el middleware chequea
  // frescura (pwdTs) contra el usuario real. Abajo se hace login HTTP real.

  const app = require('../api/index');
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const base = `http://localhost:${server.address().port}`;

  async function req(url, opts = {}) {
    const res = await fetch(`${base}${url}`, {
      redirect: 'manual',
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

  // Login HTTP real → cookie de sesión (el JWT no viaja en el body).
  async function loginCookie(email) {
    const res = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: 'test_password' })
    });
    assert.strictEqual(res.status, 200, `login real de ${email} → 200`);
    const setCookie = res.headers.get('set-cookie') || '';
    const m = setCookie.match(/auth_token=[^;]+/);
    assert.ok(m, 'login real emite cookie auth_token');
    return m[0];
  }
  const cookieOwner = await loginCookie(user.email);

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
  // Diseño nuevo: tema en <body> (menu.css lo necesita así), UN solo skip,
  // sin placeholder cuando hay foto, y la canonical es /r/:slug misma.
  assert.ok(resCover.body.includes('<body class="theme-emerald layout-classic">'), 'tema+layout en body (tokens del menú)');
  assert.strictEqual((resCover.body.split('class="cover-skip"').length - 1), 1, 'un solo enlace Saltar al menú');
  assert.ok(!resCover.body.includes('cover-hero-placeholder'), 'con foto no hay placeholder');
  assert.ok(resCover.body.includes(`rel="canonical" href="/r/${rest.slug}"`), 'canonical /r/:slug');
  assert.ok((resCover.headers.get('content-security-policy') || '').includes("script-src-attr 'none'"), 'CSP sin handlers inline');
  assert.ok(resCover.body.includes('application/ld+json'), 'JSON-LD de la portada');
  assert.ok(resCover.body.includes('"hasMenu"'), 'JSON-LD enlaza al menú');

  // GET /r/:slug sin portada → redirect al menú (dueño propio: el store
  // mantiene UN restaurante por dueño y pisaría el fixture con portada)
  const userSinCover = await db.createUser({
    email: `cover-sin-${Date.now()}@example.com`,
    password: 'test_password',
    email_confirmed_at: new Date().toISOString()
  });
  await db.flushCloudWrites();
  const restSinCover = await db.saveRestaurant(userSinCover.id, {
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

  // ── Demos: cada rubro sirve SU portada desde el catálogo (sin slug
  //    demo especial) y el legacy redirige a la demo de restaurante ──
  const resDemoCover = await req('/r/demo-restaurante?portada=1');
  assert.strictEqual(resDemoCover.status, 200, 'GET /r/demo-restaurante → 200');
  assert.ok(resDemoCover.body.includes('Lo de Marta'), 'portada demo: nombre de barrio');
  assert.ok(resDemoCover.body.includes('Pastas caseras y comida de barrio'), 'portada demo: eslogan');
  assert.ok(resDemoCover.body.includes('18 de Julio 1409'), 'portada demo: sucursal Centro');
  assert.ok(resDemoCover.body.includes('Av. Brasil 2889'), 'portada demo: sucursal Pocitos');
  assert.ok(resDemoCover.body.includes('openingHoursSpecification'), 'portada demo: horario real en JSON-LD');
  assert.ok(resDemoCover.body.includes('Demo navegable'), 'portada demo: aviso de demo visible');
  assert.ok(resDemoCover.body.includes('Destacados de la casa'), 'portada demo: sección de destacados');
  assert.ok(resDemoCover.body.includes('Milanesa napolitana clásica'), 'portada demo: la milanesa del chef aparece');
  assert.ok(resDemoCover.body.includes('Cómo llegar'), 'portada demo: link de cómo llegar');
  assert.ok(resDemoCover.body.includes('layout-classic'), 'portada demo: body con layout');
  assert.ok(resDemoCover.body.includes('theme-fuego'), 'portada demo: Lo de Marta estrena con tema fuego (horno cálido, no esmeralda)');

  // Fundido foto→fondo: la unión imagen/fondo no es una línea seca — la foto
  // se desvanece con máscara sobre el hero transparente y el fondo del tema
  // (patrón incluido) aparece a través de ella.
  const coverCss = fs.readFileSync(path.join(__dirname, '..', 'public', 'css', 'coverPage.css'), 'utf8');
  assert.ok(/\.cover-hero-img\s*\{[^}]*mask-image:\s*linear-gradient\(to bottom, #000 74%, transparent 99%\)/.test(coverCss), 'hero: la foto se funde en el fondo del tema con máscara');
  assert.ok(/\.cover-hero\s*\{[^}]*background:\s*transparent/.test(coverCss), 'hero transparente: el fondo del tema se ve a través del fundido');

  for (const [slug, nombre] of [
    ['demo-heladeria', 'Heladería La Plaza'],
    ['demo-perfumeria', 'Perfumería Norma'],
    ['demo-evento', 'Boda Martina &amp; Santi']
  ]) {
    const resDemo = await req(`/r/${slug}?portada=1`);
    assert.strictEqual(resDemo.status, 200, `GET /r/${slug} → 200`);
    assert.ok(resDemo.body.includes(nombre), `portada ${slug}: ${nombre}`);
  }

  const resLegacy = await req('/r/demo-restaurante-prueba');
  assert.strictEqual(resLegacy.status, 302, 'legacy demo-restaurante-prueba → 302');
  assert.strictEqual(resLegacy.headers.get('location'), '/r/demo-restaurante?portada=1', 'legacy redirige a la portada de Lo de Marta');

  const resApiDemo = await req('/api/cover-page/demo-restaurante');
  assert.strictEqual(resApiDemo.status, 200, 'API cover demo → 200');
  assert.strictEqual(resApiDemo.body.vm.restaurantName, 'Lo de Marta', 'API demo: nombre');
  assert.strictEqual(resApiDemo.body.vm.canonical, '/r/demo-restaurante', 'API demo: canonical');
  assert.strictEqual(resApiDemo.body.vm.locations.length, 2, 'API demo: 2 sucursales');

  console.log('✓ Runtime público: /r/:slug HTML, redirect sin portada, ?mesa=, /api/cover-page/:slug JSON+404, portadas demo + legacy');

  // ════════════════════════════════════════════════════════════════════════════
  // 3) Runtime Studio (requiere auth Bearer JWT)
  // ════════════════════════════════════════════════════════════════════════════
  console.log('   ▸ runtime Studio ...');

  // Anónimo → 401
  const resAnon = await req('/api/studio/cover-page');
  assert.strictEqual(resAnon.status, 401, 'GET anónimo → 401');

  // Dueño autenticado → 200
  const resGet = await req('/api/studio/cover-page', {
    headers: { Cookie: cookieOwner }
  });
  assert.strictEqual(resGet.status, 200, 'GET dueño → 200');
  assert.strictEqual(resGet.body.success, true, 'Studio success=true');
  assert.strictEqual(resGet.body.coverPage.enabled, true, 'coverPage.enabled');
  assert.strictEqual(resGet.body.publishable, true, 'publishable=true');

  // PATCH válido → 200
  const resPatch = await req('/api/studio/cover-page', {
    method: 'PATCH',
    headers: { Cookie: cookieOwner },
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
    headers: { Cookie: cookieOwner },
    body: { enabled: true, coverImage: '', slogan: '', story: '' }
  });
  assert.strictEqual(resPatchNoPublish.status, 400, 'PATCH no publishable → 400');
  assert.strictEqual(resPatchNoPublish.body.code, 'COVER_NOT_PUBLISHABLE', 'código');

  // PATCH sin suscripción → 403 (dueño propio, mismo motivo que arriba)
  const userSinSub = await db.createUser({
    email: `cover-nosub-${Date.now()}@example.com`,
    password: 'test_password',
    email_confirmed_at: new Date().toISOString()
  });
  await db.flushCloudWrites();
  const restSinSub = await db.saveRestaurant(userSinSub.id, {
    name: 'Sin Sub',
    bizName: 'Sin Sub',
    slug: `sin-sub-${Date.now()}`,
    phone: '59894444444',
    currency: 'USD',
    subscription: { status: 'canceled', plan: 'starter_monthly' },
    profile: { coverPage: { enabled: false } }
  });
  const cookieSinSub = await loginCookie(userSinSub.email);
  const resPatchSinSub = await req('/api/studio/cover-page', {
    method: 'PATCH',
    headers: { Cookie: cookieSinSub },
    body: { enabled: true, coverImage: 'https://x.com/img.jpg', slogan: 'x' }
  });
  assert.strictEqual(resPatchSinSub.status, 403, 'PATCH sin subs → 403');
  assert.strictEqual(resPatchSinSub.body.code, 'SUBSCRIPTION_REQUIRED', 'código');

  // DELETE → 200
  const resDelete = await req('/api/studio/cover-page', {
    method: 'DELETE',
    headers: { Cookie: cookieOwner }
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

// El harness ANTERIOR hacía process.exit(0) sin esperar la promesa:
// el runtime nunca se ejecutaba. Ahora sí: await + exit codes reales.
runTests()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('❌ Falló:', err.message);
    process.exit(1);
  });
