/**
 * api/routes/coverPage.js
 * ───────────────────────
 * Rutas públicas de la Portada de Restaurante.
 * GET /r/:slug          → portada SSR, o redirect 302 a /m/:slug si no hay.
 * GET /api/cover-page/:slug → JSON liviano del view model (hidratación).
 *
 * No hay demo especial "de portada": los 4 rubros demo tienen su portada
 * configurada en el catálogo (ver demoRestaurants.js) y /r/demo-* la sirve
 * igual que un local real. El slug legacy 'demo-restaurante-prueba'
 * redirige a la demo de restaurante (links viejos compartidos).
 */

const express = require('express');
const path = require('path');
const { renderCoverPage } = require('../utils/coverPageRenderer');
const coverPageService = require('../services/coverPageService');

const LEGACY_DEMO_SLUG = 'demo-restaurante-prueba';
const LEGACY_DEMO_TARGET = '/r/demo-restaurante?portada=1';

// ── GET /r/:slug ────────────────────────────────────────────────────────
const router = express.Router();
router.get('/:slug', async (req, res) => {
  const slug = req.params.slug;
  if (!slug || !/^[a-z0-9-]+$/.test(slug)) {
    // La misma 404 del sitio (nunca texto plano en producción).
    return res.status(404).sendFile(path.join(__dirname, '../../public/404.html'));
  }

  if (slug === LEGACY_DEMO_SLUG) {
    return res.redirect(302, LEGACY_DEMO_TARGET);
  }

  try {
    // Saltar la portada si el comensal viene de un QR de mesa (?mesa/?table)
    // o pidió directo (?pedir): el menú necesita esos params, se conservan.
    const params = new URLSearchParams(req.query);
    if (params.has('mesa') || params.has('table') || params.has('pedir')) {
      const qs = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
      return res.redirect(302, `/m/${slug}${qs}`);
    }

    const vm = await coverPageService.getCoverPageViewModel(slug, { nowMs: Date.now() });
    if (!vm) {
      // Sin portada activa/publicable → el menú directo (nunca un error).
      return res.redirect(302, `/m/${slug}`);
    }

    const etag = `"${vm.slug}|${vm.updatedAt || ''}|${vm.themeClass || ''}"`;
    if (req.headers['if-none-match'] === etag) {
      return res.status(304).send();
    }

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=3600');
    res.setHeader('ETag', etag);
    return res.send(renderCoverPage(vm));
  } catch (e) {
    // Fall-open: si algo falla, menú directo en lugar de error.
    return res.redirect(302, `/m/${slug}`);
  }
});

// ── GET /api/cover-page/:slug ───────────────────────────────────────────
const jsonRouter = express.Router();
jsonRouter.get('/:slug', async (req, res) => {
  const slug = req.params.slug;
  if (!slug || !/^[a-z0-9-]+$/.test(slug)) {
    return res.status(404).json({ success: false, error: 'No encontrado' });
  }
  if (slug === LEGACY_DEMO_SLUG) {
    return res.redirect(302, `/api/cover-page/demo-restaurante`);
  }
  try {
    const vm = await coverPageService.getCoverPageViewModel(slug, { nowMs: Date.now() });
    if (!vm) return res.status(404).json({ success: false, error: 'Portada no disponible' });
    return res.json({ success: true, vm });
  } catch (e) {
    return res.status(500).json({ success: false, error: 'Error interno' });
  }
});

module.exports = router;
module.exports.jsonRouter = jsonRouter;
module.exports.LEGACY_DEMO_SLUG = LEGACY_DEMO_SLUG;
