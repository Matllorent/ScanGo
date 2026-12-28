/**
 * api/routes/menuSsr.js
 * ─────────────────────
 * SSR del menú público (/m/:slug): HTML con OG/canonical/JSON-LD por
 * restaurante, CSP estricta y ETag con s-maxage. Extraído de api/index.js sin
 * cambios de comportamiento. Se monta como app.use('/m', menuSsrRouter).
 */
const express = require('express');
const fs = require('fs');
const path = require('path');
const db = require('../../src/db/db');
const billingOrchestrator = require('../../src/billing/orchestrator');
const seoDiscovery = require('../utils/seoDiscovery');
const securityHeaders = require('../utils/securityHeaders');
const { getDemoRestaurant } = require('../utils/demoRestaurants');
const { resolveBranchOverridePrice, normalizeBranchCustomDishes } = require('../utils/menuResponse');
const { PUBLIC_DIR, SEND_FILE_OPTIONS } = require('../utils/paths');

const router = express.Router();

// SEO & OpenGraph Dynamic Public Menu Route
router.get('/:slug', async (req, res) => {
  try {
    const slug = (req.params.slug || '').toLowerCase();
    // Demos por rubro: se resuelven sin DB (in-memory, siempre online).
    let restaurant = db.findRestaurantBySlug(slug);
    if (!restaurant) restaurant = await db.lazyLoadRestaurant(slug);
    restaurant = restaurant || getDemoRestaurant(slug);
    const menuHtmlPath = path.join(PUBLIC_DIR, 'menu.html');

    if (fs.existsSync(menuHtmlPath) && restaurant) {
    let html = fs.readFileSync(menuHtmlPath, 'utf8');
    const appUrl = (process.env.APP_URL || 'https://scango.uy').replace(/\/+$/, '');
    const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, character => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    })[character]);
    const toAbsoluteUrl = (value, fallback = null) => {
      if (!value) return fallback;
      try {
        const url = new URL(value, `${appUrl}/`);
        return ['http:', 'https:'].includes(url.protocol) ? url.href : fallback;
      } catch (e) {
        return fallback;
      }
    };
    const requestedBranch = String(req.query.branch || req.query.sucursal || '').toLowerCase().trim();
    const activeBranch = (restaurant.branches || []).find(branch =>
      requestedBranch && [branch.id, branch.slug].some(value => String(value || '').toLowerCase() === requestedBranch)
    ) || null;
    const restaurantName = activeBranch
      ? `${restaurant.name || restaurant.bizName || 'Menú Digital'} — ${activeBranch.name}`
      : (restaurant.name || restaurant.bizName || 'Menú Digital');
    // Evento (boda/15/cumpleaños/catering): el preview al compartir debe contar la
    // celebración (pareja/fecha/lugar), no el genérico "ScanGo".
    const eventCfg = restaurant.eventConfig || {};
    const isEventMenu = Boolean(
      restaurant.businessType === 'events' ||
        restaurant.eventType ||
        eventCfg.eventType ||
        eventCfg.coupleNames ||
        (restaurant.weddingItinerary && restaurant.weddingItinerary.enabled)
    );
    const resolveEventTypeLabel = eventType => {
      switch (String(eventType || '').toLowerCase()) {
        case 'cumple_15':
          return 'Cumpleaños de 15';
        case 'birthday':
          return 'Cumpleaños';
        case 'catering':
          return 'Evento';
        case 'wedding':
          return 'Boda';
        default:
          return 'Evento';
      }
    };
    const eventTypeLabel = resolveEventTypeLabel(restaurant.eventType || eventCfg.eventType || 'wedding');
    const eventCouple = String(
      (restaurant.weddingItinerary && restaurant.weddingItinerary.coupleNames) || eventCfg.coupleNames || ''
    ).trim();
    const eventWhere = [
      (restaurant.weddingItinerary && restaurant.weddingItinerary.date) || eventCfg.date,
      (restaurant.weddingItinerary && restaurant.weddingItinerary.venue) || eventCfg.venue
    ]
      .map(value => String(value || '').trim())
      .filter(Boolean);
    const title = isEventMenu
      ? `${eventTypeLabel}${eventCouple ? `: ${eventCouple}` : ''} — ${restaurantName} — ScanGo`
      : `${restaurantName} — ScanGo`;
    const slogan =
      isEventMenu && eventWhere.length
        ? eventWhere.join(' · ')
        : restaurant.slogan || 'Especialidad, masas artesanales y cocina de autor';
    const ogImage = toAbsoluteUrl(
      restaurant.bannerUrl || restaurant.logoUrl || eventCfg.heroImage,
      `${appUrl}/og-cover.png`
    );
    const branchQuery = activeBranch ? `?branch=${encodeURIComponent(activeBranch.slug || activeBranch.id)}` : '';
    const menuUrl = `${appUrl}/m/${encodeURIComponent(restaurant.slug || slug)}${branchQuery}`;
    const normalized = normalizeBranchCustomDishes(restaurant.categories, restaurant.dishes, activeBranch?.customDishes || null);
    const categories = normalized.categories;
    // Defensa para verticales sin carta cargada (eventos/heladerías frescas):
    // normalizeBranchCustomDishes puede devolver dishes: undefined.
    let dishes = Array.isArray(normalized.dishes) ? normalized.dishes : [];

    if (activeBranch?.overridePrices && typeof activeBranch.overridePrices === 'object') {
      dishes = dishes.map(dish => ({
        ...dish,
        price: resolveBranchOverridePrice(activeBranch.overridePrices, dish.id, dish.price)
      }));
    }

    const currencyAliases = {
      '$U': 'UYU', U$U: 'UYU', UYU: 'UYU',
      USD: 'USD', 'US$': 'USD', 'U$S': 'USD',
      ARS: 'ARS', 'AR$': 'ARS', BRL: 'BRL', 'R$': 'BRL',
      CLP: 'CLP', MXN: 'MXN', COP: 'COP', EUR: 'EUR', '€': 'EUR', GBP: 'GBP', '£': 'GBP'
    };
    const currencyInput = String(restaurant.currency || '').trim().toUpperCase();
    const priceCurrency = currencyAliases[currencyInput] || (/^[A-Z]{3}$/.test(currencyInput) ? currencyInput : null);
    const resolveSuitableForDiet = dish => {
      const tags = Array.isArray(dish.tags) ? dish.tags.map(t => String(t || '').toLowerCase().trim()) : [];
      const diets = [];
      const isGlutenFree = Boolean(
        dish.isGlutenFree || dish.celiac ||
        tags.some(t => ['celiac', 'singluten', 'sin_tacc', 'sintacc', 'gluten_free', 'glutenfree', 'no_tacc', 'notacc'].includes(t))
      );
      if (isGlutenFree) diets.push('https://schema.org/GlutenFreeDiet');
      const isVegan = Boolean(
        dish.isVegan ||
        tags.some(t => ['vegan', 'vegano'].includes(t))
      );
      if (isVegan) diets.push('https://schema.org/VeganDiet');
      const isVegetarian = Boolean(
        dish.isVegetarian || dish.isVeggie ||
        tags.some(t => ['veggie', 'vegetariano', 'vegetarian'].includes(t))
      );
      if (isVegetarian) diets.push('https://schema.org/VegetarianDiet');
      const isLactoseFree = Boolean(
        dish.isLactoseFree ||
        tags.some(t => ['sin_lactosa', 'sinlactosa', 'lactose_free', 'lactosefree'].includes(t))
      );
      if (isLactoseFree) diets.push('https://schema.org/LowLactoseDiet');
      const isHalal = Boolean(
        dish.isHalal ||
        tags.some(t => ['halal'].includes(t))
      );
      if (isHalal) diets.push('https://schema.org/HalalDiet');
      const isKosher = Boolean(
        dish.isKosher ||
        tags.some(t => ['kosher'].includes(t))
      );
      if (isKosher) diets.push('https://schema.org/KosherDiet');
      return diets.length === 1 ? diets[0] : (diets.length > 1 ? diets : null);
    };

    const toMenuItem = dish => {
      const item = {
        '@type': 'MenuItem',
        name: String(dish.name || 'Plato'),
        ...(dish.description ? { description: String(dish.description) } : {})
      };
      const image = toAbsoluteUrl(dish.photoUrl || dish.imageUrl || dish.image || dish.photo);
      if (image) item.image = image;

      const price = dish.price;
      if (price !== null && price !== undefined && price !== '' && Number.isFinite(Number(price))) {
        item.offers = {
          '@type': 'Offer',
          price: String(Number(price)),
          ...(priceCurrency ? { priceCurrency } : {})
        };
      }
      const suitableForDiet = resolveSuitableForDiet(dish);
      if (suitableForDiet) item.suitableForDiet = suitableForDiet;
      return item;
    };
    const menuSections = categories.map(category => ({
      '@type': 'MenuSection',
      name: String(category.name || 'Categoría'),
      hasMenuItem: dishes.filter(dish => dish.categoryId === category.id).map(toMenuItem)
    }));
    const uncategorizedDishes = dishes.filter(dish => !categories.some(category => category.id === dish.categoryId));
    if (uncategorizedDishes.length) {
      menuSections.push({
        '@type': 'MenuSection',
        name: 'Otros',
        hasMenuItem: uncategorizedDishes.map(toMenuItem)
      });
    }

    const address = activeBranch?.address || restaurant.address || '';
    const city = restaurant.city || '';
    const imageUrl = toAbsoluteUrl(
      restaurant.bannerUrl || restaurant.logoUrl || eventCfg.heroImage,
      `${appUrl}/og-cover.png`
    );
    const structuredData = {
      '@context': 'https://schema.org',
      '@type': 'Restaurant',
      '@id': `${menuUrl}#restaurant`,
      name: restaurantName,
      url: menuUrl,
      image: imageUrl,
      description: String(slogan),
      ...(activeBranch?.phone || restaurant.phone ? { telephone: activeBranch?.phone || restaurant.phone } : {}),
      ...(address || city ? {
        address: {
          '@type': 'PostalAddress',
          ...(address ? { streetAddress: String(address) } : {}),
          ...(city ? { addressLocality: String(city) } : {}),
          ...(restaurant.addressCountry ? { addressCountry: String(restaurant.addressCountry) } : {})
        }
      } : {}),
      hasMenu: {
        '@type': 'Menu',
        '@id': `${menuUrl}#menu`,
        name: `Menú de ${restaurantName}`,
        inLanguage: 'es',
        hasMenuSection: menuSections
      },
      // SEO local: zona de servicio para búsquedas "cerca de mí".
      ...(city ? { areaServed: String(city) } : {}),
      ...(seoDiscovery.buildOpeningHoursFromSchedule(restaurant) || {}),
      ...(restaurant.priceRange ? { priceRange: restaurant.priceRange } : {}),
      ...(Array.isArray(restaurant.sameAs) && restaurant.sameAs.length ? { sameAs: restaurant.sameAs } : {}),
      ...(Number.isFinite(Number(restaurant.latitude)) && Number.isFinite(Number(restaurant.longitude)) ? {
        geo: {
          '@type': 'GeoCoordinates',
          latitude: Number(restaurant.latitude),
          longitude: Number(restaurant.longitude)
        }
      } : {}),
      ...(restaurant.servesCuisine ? { servesCuisine: restaurant.servesCuisine } : (restaurant.categories && restaurant.categories.length > 0 ? { servesCuisine: restaurant.categories.map(c => c.name) } : {}))
    };
    const safeJsonLd = JSON.stringify(structuredData).replace(/[<>&\u2028\u2029]/g, character => ({
      '<': '\\u003c',
      '>': '\\u003e',
      '&': '\\u0026',
      '\u2028': '\\u2028',
      '\u2029': '\\u2029'
    })[character]);
    const ogTags = `
      <meta name="description" content="${escapeHtml(slogan)}" />
      <link rel="canonical" href="${escapeHtml(menuUrl)}" />
      <meta property="og:title" content="${escapeHtml(title)}" />
      <meta property="og:description" content="${escapeHtml(slogan)}" />
      <meta property="og:image" content="${escapeHtml(ogImage)}" />
      <meta property="og:url" content="${escapeHtml(menuUrl)}" />
      <meta property="og:type" content="restaurant.menu" />
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content="${escapeHtml(title)}" />
      <meta name="twitter:description" content="${escapeHtml(slogan)}" />
      <meta name="twitter:image" content="${escapeHtml(ogImage)}" />
      <script type="application/ld+json">${safeJsonLd}</script>
    `;

    // IMPORTANTE: replace con FUNCIÓN, no con string. String.prototype.replace
    // interpreta patrones `$` en el reemplazo ($&, $$, $', ...): si el título o el
    // JSON-LD inyectado contienen `$` (p.ej. priceRange "$$$" o un nombre con $),
    // un reemplazo-string los corrompe (V8 colapsa "$$$" → "$$"). Una función
    // devuelve el texto literal sin procesar los `$`. (Bug real cazado por
    // test-seo-discovery al agregar priceRange "$$$" al JSON-LD del SSR.)
    html = html.replace(/<title>[\s\S]*?<\/title>/i, () => `<title>${escapeHtml(title)}</title>`);
    html = html.replace('</head>', () => `${ogTags}\n</head>`);
    // Falso positivo verificado: TODO dato de restaurante inyectado en `html` pasa por
    // escapeHtml() (ogTags, title) o por safeJsonLd (JSON.stringify + escape de <>& y \u2028\u2029);
    // la base `html` es el template estático de menu.html, sin interpolación de usuario.
    // CSP estricto del menú público (/m/*): sin 'unsafe-inline' en script-src ni
    // script-src-attr (todo handler vía data-js-* + dom-bindings.js).
    let cspValue = '';
    try {
      cspValue = securityHeaders.getSecurityHeaders({ strictMenu: true })['Content-Security-Policy'] || '';
    } catch (cspErr) {
      console.error('[MenuSSR] CSP error:', cspErr.message);
      cspValue = "default-src 'self'; script-src-attr 'none'";
    }
    res.setHeader('Content-Security-Policy', cspValue);
    // ETag + CDN cache del SSR público: revalidación barata para crawlers/CDN
    // sin cambiar contenido ni CSP. La clave incluye updatedAt/createdAt para
    // invalidar al editar la carta, MÁS subscription.updatedAt: un flip de
    // suscripción por webhook/cron también cambia el HTML (menú pausado ↔
    // online) y sin esto el navegador/CDN respondería 304 con lo viejo.
    const subTs = (restaurant.subscription && restaurant.subscription.updatedAt) || '';
    const menuEtag = 'W/"m-' + restaurant.slug + '-' + (restaurant.updatedAt || restaurant.createdAt || '') + '-' + subTs + '-' + html.length + '"';
    res.setHeader('ETag', menuEtag);
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=60, stale-while-revalidate=300');
    if (req.headers['if-none-match'] === menuEtag) {
      return res.status(304).end();
    }
    // Declaración explícita de charset UTF-8 para que rastreadores externos
    // (WhatsApp, Telegram, Facebook, etc.) lean los OG tags con los caracteres
    // especiales (ú, •, —, etc.) correctamente y sin mojibake.
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    const finalHtml = html || '<html><body>Menu no disponible</body></html>';
    return res.send(finalHtml); // nosemgrep: javascript.express.security.audit.xss.direct-response-write.direct-response-write
  }

  res.sendFile(menuHtmlPath, SEND_FILE_OPTIONS);
  } catch (e) {
    // Fall-open absoluto: si algo falla en el SSR del menú, servir HTML mínimo
    // en lugar de error 500, para que el comensal siempre vea algo.
    console.error('[MenuSSR] Error renderizando /m/:slug:', e.message);
    try {
      if (!res.headersSent) {
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        // El slug va dentro de un <script>: solo pasa si matchea la allowlist
        // de slugs del producto ([a-z0-9-]), que no puede romper ni la cadena
        // JS ni el elemento script. Cualquier otra cosa → raíz del menú.
        const safeSlug = /^[a-z0-9-]+$/.test(req.params.slug || '') ? req.params.slug : '';
        res.status(200).send('<html><body><script>window.location.replace("/m/'+ safeSlug +'");</script></body></html>'); // nosemgrep: javascript.express.security.injection.raw-html-format.raw-html-format -- slug validado por allowlist [a-z0-9-] arriba
      }
    } catch {
      // Último recurso
      try { if (!res.headersSent) res.status(500).send('Error interno'); } catch {}
    }
  }
});

module.exports = router;
