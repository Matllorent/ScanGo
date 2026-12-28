/**
 * api/routes/studio/coverPage.js
 * ───────────────────────────────
 * Rutas de Studio para editar la Portada de Restaurante.
 * GET  /api/studio/cover-page   → obtener configuración actual
 * PATCH /api/studio/cover-page  → guardar configuración
 * DELETE /api/studio/cover-page → desactivar portada
 */

const express = require('express');
const router = express.Router();
const db = require('../../../src/db/db');
const { sanitizeCoverPage, isCoverPagePublishable } = require('../../utils/coverPage');
const coverPageService = require('../../services/coverPageService');
const { authMiddleware } = require('../../middleware/auth');
const { tenantGuard } = require('../../middleware/tenantGuard');

// ── GET /api/studio/cover-page ──────────────────────────────────────────
router.get('/', authMiddleware, async (req, res) => {
  try {
    const restaurant = req.restaurant || await _getRestaurantByUser(req.user?.userId);
    if (!restaurant) return res.status(404).json({ error: 'Restaurante no encontrado' });

    const profile = restaurant.profile || restaurant;
    const cp = profile.coverPage || {};

    res.json({
      success: true,
      coverPage: {
        enabled: Boolean(cp.enabled),
        coverImage: cp.coverImage || '',
        coverImagePosition: cp.coverImagePosition || 'center',
        slogan: cp.slogan || '',
        story: cp.story || '',
        values: cp.values || [],
        noindex: Boolean(cp.noindex),
        ctaText: cp.ctaText || 'Ver menú y pedir',
        ctaUrl: cp.ctaUrl || '',
        showHours: cp.showHours !== false,
        showWhatsApp: cp.showWhatsApp !== false,
        showLocations: cp.showLocations !== false,
        updatedAt: cp.updatedAt || null
      },
      publishable: isCoverPagePublishable(cp.enabled ? cp : null)
    });
  } catch (e) {
    res.status(500).json({ error: 'Error interno' });
  }
});

// ── PATCH /api/studio/cover-page ────────────────────────────────────────
router.patch('/', authMiddleware, tenantGuard, async (req, res) => {
  try {
    // authMiddleware deja req.user (no req.restaurant): resolver igual que el GET.
    const restaurant = req.restaurant || await _getRestaurantByUser(req.user?.userId);
    if (!restaurant) return res.status(404).json({ error: 'Restaurante no encontrado' });

    // Verificar suscripción activa (mismo gate que Studio)
    const sub = restaurant.subscription || {};
    if (sub.status !== 'active' && sub.status !== 'trialing') {
      return res.status(403).json({ error: 'La portada requiere suscripción activa', code: 'SUBSCRIPTION_REQUIRED' });
    }

    const raw = req.body || {};
    const clean = sanitizeCoverPage(raw);

    if (clean.enabled && !isCoverPagePublishable(clean)) {
      return res.status(400).json({
        error: 'La portada no se puede publicar: necesita foto de portada y eslogan o historia',
        code: 'COVER_NOT_PUBLISHABLE'
      });
    }

    const profile = { ...(restaurant.profile || restaurant), coverPage: { ...clean, updatedAt: new Date().toISOString() } };

    if (typeof db.saveRestaurant === 'function') {
      await db.saveRestaurant(restaurant.userId, { ...restaurant, profile });
    } else if (typeof db.updateRestaurant === 'function') {
      await db.updateRestaurant(restaurant.id, { profile });
    } else {
      return res.status(500).json({ error: 'No hay método de persistencia disponible' });
    }

    coverPageService.invalidateCoverCache(restaurant.slug || restaurant.id);

    const vm = { ...clean, updatedAt: clean.updatedAt || new Date().toISOString() };
    res.json({ success: true, coverPage: vm });
  } catch (e) {
    res.status(500).json({ error: 'Error interno' });
  }
});

// ── DELETE /api/studio/cover-page ───────────────────────────────────────
router.delete('/', authMiddleware, tenantGuard, async (req, res) => {
  try {
    const restaurant = req.restaurant || await _getRestaurantByUser(req.user?.userId);
    if (!restaurant) return res.status(404).json({ error: 'Restaurante no encontrado' });

    const profile = { ...(restaurant.profile || restaurant), coverPage: { enabled: false } };

    if (typeof db.saveRestaurant === 'function') {
      await db.saveRestaurant(restaurant.userId, { ...restaurant, profile });
    } else if (typeof db.updateRestaurant === 'function') {
      await db.updateRestaurant(restaurant.id, { profile });
    } else {
      return res.status(500).json({ error: 'No hay método de persistencia disponible' });
    }

    coverPageService.invalidateCoverCache(restaurant.slug || restaurant.id);

    res.json({ success: true, message: 'Portada desactivada' });
  } catch (e) {
    res.status(500).json({ error: 'Error interno' });
  }
});

// ── Helpers ─────────────────────────────────────────────────────────────

async function _getRestaurantByUser(userId) {
  if (!db) return null;
  if (typeof db.findRestaurantByUserId === 'function') return db.findRestaurantByUserId(userId);
  if (typeof db.getAllRestaurantsAsync === 'function') {
    try {
      const all = await db.getAllRestaurantsAsync();
      return all.find(r => r.userId === userId || r.user_id === userId);
    } catch { return null; }
  }
  return null;
}

module.exports = router;
