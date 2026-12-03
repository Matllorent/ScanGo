/**
 * api/routes/coverPage.js
 * ───────────────────────
 * Rutas públicas de la Portada de Restaurante.
 * GET /r/:slug → sirve la portada SSR o redirige al menú si no está activa.
 * GET /api/cover-page/:slug → datos ligeros (JSON) para frontend/hidratación.
 */

const express = require('express');
const router = express.Router();
const db = require('../../src/db/db');
const { buildCoverPageViewModel } = require('../utils/coverPage');
const { renderCoverPage } = require('../utils/coverPageRenderer');
const coverPageService = require('../services/coverPageService');
const { invalidateMenuCache } = require('../middleware/cache');

// ── GET /r/:slug ────────────────────────────────────────────────────────
router.get('/:slug', async (req, res) => {
  const slug = req.params.slug;
  if (!slug || !/^[a-z0-9-]+$/.test(slug)) {
    return res.status(404).send('No encontrado');
  }

  // ── Demo público con datos claramente falsos ──────────────────────────
  if (slug === 'demo-restaurante-prueba') {
    try {
      const params = new URLSearchParams(req.query);
      if (params.has('mesa') || params.has('table') || params.has('pedir')) {
        return res.redirect(302, `/m/demo-restaurante-prueba${req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : ''}`);
      }

      const demoVm = {
        slug: 'demo-restaurante-prueba',
        canonical: '/m/demo-restaurante-prueba',
        title: 'Restaurante Prueba S.A. — Portada · ScanGo (DEMO)',
        description: 'Este es un restaurante de ejemplo con datos falsos. No es un local real.',
        noindex: true,
        coverImage: 'https://images.unsplash.com/photo-1556912076-8b724777127c?auto=format&fit=crop&w=1200&q=80',
        restaurantName: 'Restaurante Prueba S.A.',
        slogan: 'Datos de ejemplo — No es un local real',
        story: 'Este restaurante es una demostración de ScanGo. Todos los datos son ficticios y se crearon solo para probar la portada antes del menú.',
        values: [
          { text: 'Demo', badgeClass: 'cover-value-demo' },
          { text: 'Prueba', badgeClass: 'cover-value-prueba' },
          { text: 'Ejemplo', badgeClass: 'cover-value-ejemplo' }
        ],
        status: { isOpen: true, reason: 'Abierto (demo)', badgeClass: 'open' },
        ctaHref: '/m/demo-restaurante-prueba',
        ctaText: 'Ver menú de demo →',
        whatsappHref: 'https://wa.me/59899113030?text=Hola,%20vi%20la%20portada%20de%20demo%20y%20quiero%20pedir',
        skipHref: '/m/demo-restaurante-prueba',
        locations: [
          { name: 'Sucursal Centro (demo)', address: 'Calle Falsa 123, Montevideo', phone: '+598 99 111 222', menuHref: '/m/demo-restaurante-prueba?branch=centro' },
          { name: 'Sucursal Pocitos (demo)', address: 'Avenida Siempre Viva 456, Montevideo', phone: '+598 99 333 444', menuHref: '/m/demo-restaurante-prueba?branch=pocitos' }
        ]
      };

      const html = renderCoverPage(demoVm, 'theme-emerald');

      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=3600');
      res.setHeader('ETag', '"demo-cover-v1"');
      res.send(html);
      return;
    } catch (e) {
      console.error('[CoverPage] Error renderizando demo:', e.message);
      return res.redirect(302, `/m/${slug}`);
    }
  }

  try {
    // Saltar portada si el comensal viene con ?mesa=, ?table= o ?pedir=1
    const params = new URLSearchParams(req.query);
    if (params.has('mesa') || params.has('table') || params.has('pedir')) {
      return res.redirect(302, `/m/${slug}${req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : ''}`);
    }

    const vm = await coverPageService.getCoverPageViewModel(slug, { nowMs: Date.now() });

    if (!vm) {
      // No hay portada activa o no es publicable → redirigir al menú directo
      return res.redirect(302, `/m/${slug}`);
    }

    // ETag basado en updatedAt del restaurante + updatedAt de coverPage
    const restaurant = await _getRestaurant(slug);
    const etag = `"${(restaurant && restaurant.updatedAt) || ''}|${(restaurant && restaurant.profile && restaurant.profile.coverPage && restaurant.profile.coverPage.updatedAt) || ''}"`;

    if (req.headers['if-none-match'] === etag) {
      return res.status(304).send();
    }

    // Determinar tema del restaurante
    const theme = (restaurant && restaurant.theme) || 'emerald';
    const themeClass = `theme-${theme}`;

    const html = renderCoverPage(vm, themeClass);

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=3600');
    res.setHeader('ETag', etag);
    res.send(html);
  } catch (e) {
    // Fall-open: si algo falla, servir el menú directo en lugar de error
    return res.redirect(302, `/m/${slug}`);
  }
});

// ── GET /api/cover-page/:slug ───────────────────────────────────────────
router.get('/:slug', async (req, res) => {
  const slug = req.params.slug;
  if (!slug) return res.status(404).json({ error: 'No encontrado' });

  try {
    const vm = await coverPageService.getCoverPageViewModel(slug, { nowMs: Date.now() });
    if (!vm) return res.status(404).json({ error: 'Portada no disponible' });

    res.json({ success: true, vm });
  } catch (e) {
    res.status(500).json({ error: 'Error interno' });
  }
});

// ── Helpers ─────────────────────────────────────────────────────────────

async function _getRestaurant(slug) {
  if (!db) return null;
  if (typeof db.findRestaurantBySlug === 'function') return db.findRestaurantBySlug(slug);
  if (typeof db.lazyLoadRestaurant === 'function') {
    try {
      const r = await db.lazyLoadRestaurant(slug);
      return r && r.restaurant ? r.restaurant : null;
    } catch { return null; }
  }
  return null;
}

module.exports = router;
