/**
 * api/services/coverPageService.js
 * ────────────────────────────────
 * Capa de I/O para la Portada de Restaurante.
 * Caché en proceso (60s) + single-flight (5s) + dual-write tolerante.
 * Patrón idéntico al menú público.
 */

const db = require('../../src/db/db');
const { buildCoverPageViewModel } = require('../utils/coverPage');
const { getDemoRestaurant, isDemoSlug } = require('../utils/demoRestaurants');

// ── Caché en proceso ────────────────────────────────────────────────────
let _coverCache = new Map();   // slug → { at, vm, etag }
let _coverInflight = new Map(); // slug → Promise (single-flight dedupe)

const COVER_CACHE_TTL_MS = 60 * 1000;   // 60 s
const COVER_SINGLE_FLIGHT_MS = 5 * 1000; // 5 s

/**
 * Obtiene el view model de portada para un slug.
 * Usa caché de proceso + single-flight para evitar consultas duplicadas.
 * @param {string} slug
 * @param {object} [opts] - { nowMs }
 * @returns {Promise<object|null>}
 */
async function getCoverPageViewModel(slug, opts = {}) {
  if (!slug || typeof slug !== 'string') return null;

  const nowMs = opts.nowMs != null ? Number(opts.nowMs) : Date.now();

  // 1. Caché de proceso
  const cached = _coverCache.get(slug);
  if (cached && nowMs - cached.at < COVER_CACHE_TTL_MS) {
    return cached.vm;
  }

  // 2. Single-flight: si ya hay una petición en vuelo para este slug, esperarla
  if (_coverInflight.has(slug)) {
    return _coverInflight.get(slug);
  }

  // 3. Ejecutar consulta
  const promise = (async () => {
    try {
      // Demos por rubro: la portada sale del catálogo in-memory (mismo
      // criterio que /api/menu/:slug), sin tocar DB ni persistir nada.
      const restaurant = isDemoSlug(slug)
        ? getDemoRestaurant(slug)
        : await _fetchRestaurantBySlug(slug);
      if (!restaurant) return null;

      const appUrl = String(process.env.APP_URL || '').trim().replace(/\/+$/, '');
      const vm = buildCoverPageViewModel(restaurant, { nowMs, baseUrl: appUrl });
      if (!vm) return null;

      const etag = `${restaurant.updatedAt || ''}|${(restaurant.profile && restaurant.profile.coverPage && restaurant.profile.coverPage.updatedAt) || ''}`;

      _coverCache.set(slug, { at: nowMs, vm, etag });
      return vm;
    } finally {
      _coverInflight.delete(slug);
    }
  })();

  _coverInflight.set(slug, promise);
  return promise;
}

/**
 * Invalida la caché de portada para un slug.
 * @param {string} slug
 */
function invalidateCoverCache(slug) {
  if (!slug) return;
  _coverCache.delete(slug);
  // No tocamos _coverInflight (deja que termine la petición en vuelo)
}

// ── Fetch helpers ───────────────────────────────────────────────────────

async function _fetchRestaurantBySlug(slug) {
  // Intento 1: busca síncrona en el espejo local (rápido)
  const local = _findLocalRestaurant(slug);
  if (local) return local;

  // Intento 2: hidratación lazy desde Supabase
  if (db && typeof db.lazyLoadRestaurant === 'function') {
    try {
      const result = await db.lazyLoadRestaurant(slug);
      if (result && result.found && result.restaurant) return result.restaurant;
    } catch (e) {
      // Fall-open: si cloud falla, devolvemos null (la portada no se muestra)
      console.warn('[CoverPage] Cloud lookup failed:', e.message);
    }
  }

  // Intento 3: listado completo async (para crons o admin)
  if (db && typeof db.getAllRestaurantsAsync === 'function') {
    try {
      const all = await db.getAllRestaurantsAsync();
      return all.find(r => r.slug === slug);
    } catch (e) {
      console.warn('[CoverPage] getAllRestaurantsAsync failed:', e.message);
    }
  }

  return null;
}

function _findLocalRestaurant(slug) {
  if (!db) return null;
  // Intento por funciones existentes
  if (typeof db.findRestaurantBySlug === 'function') {
    return db.findRestaurantBySlug(slug);
  }
  if (typeof db.readRestaurants === 'function') {
    return db.readRestaurants().find(r => r.slug === slug);
  }
  if (typeof db.getRestaurantBySlug === 'function') {
    return db.getRestaurantBySlug(slug);
  }
  return null;
}

module.exports = {
  getCoverPageViewModel,
  invalidateCoverCache,
  COVER_CACHE_TTL_MS,
  COVER_SINGLE_FLIGHT_MS
};
