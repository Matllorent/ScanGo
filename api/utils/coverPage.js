/**
 * api/utils/coverPage.js
 * ───────────────────────
 * Módulo PURO para la Portada de Restaurante.
 * Cero I/O, cero requires de src/db, routes o middleware.
 * Toda la lógica de decisión es testeable en Node directamente.
 *
 * Entrada: objeto restaurant (del JSON local o espejo cloud)
 * Salida: configuración de portada resuelta y lista para renderizar.
 */

// ── Constantes ──────────────────────────────────────────────────────────
const MAX_VALUES = 3;
const MAX_VALUE_LEN = 24;
const MAX_SLOGAN_LEN = 80;
const MAX_STORY_LEN = 500;
const MAX_CTA_LEN = 40;

// ── Defaults ────────────────────────────────────────────────────────────
const DEFAULT_CTA_TEXT = 'Ver menú y pedir';
const DEFAULT_CTA_URL = null; // null = /m/:slug

// ── Sanitizadores ───────────────────────────────────────────────────────

function sanitizeString(str, maxLen) {
  if (typeof str !== 'string') return '';
  return str.trim().slice(0, maxLen);
}

function sanitizeUrl(url) {
  if (!url) return '';
  const clean = String(url).trim();
  if (!clean) return '';
  // Solo rutas relativas que empiecen con / o https://
  if (clean.startsWith('/')) return clean;
  if (clean.startsWith('https://')) return clean;
  return '';
}

/**
 * Resuelve la configuración de portada de un restaurant.
 * Devuelve null si no hay coverPage o no está habilitada.
 * @param {object} restaurant - objeto restaurant completo
 * @returns {object|null}
 */
function resolveCoverPage(restaurant) {
  if (!restaurant || typeof restaurant !== 'object') return null;

  const profile = restaurant.profile || restaurant;
  const cp = profile.coverPage;
  if (!cp || typeof cp !== 'object') return null;
  if (cp.enabled !== true) return null;

  return {
    enabled: true,
    coverImage: sanitizeString(cp.coverImage, 2000) || '',
    slogan: sanitizeString(cp.slogan, MAX_SLOGAN_LEN),
    story: sanitizeString(cp.story, MAX_STORY_LEN),
    values: sanitizeValues(cp.values),
    noindex: Boolean(cp.noindex),
    ctaText: sanitizeString(cp.ctaText, MAX_CTA_LEN) || DEFAULT_CTA_TEXT,
    ctaUrl: sanitizeUrl(cp.ctaUrl) || '',
    showHours: Boolean(cp.showHours !== false), // default true
    showWhatsApp: Boolean(cp.showWhatsApp !== false), // default true
    showLocations: Boolean(cp.showLocations !== false), // default true
    updatedAt: cp.updatedAt || null
  };
}

/**
 * Sanitiza el array de valores.
 * @param {any} values
 * @returns {Array<string>}
 */
function sanitizeValues(values) {
  if (!Array.isArray(values)) return [];
  const cleaned = [];
  const seen = new Set();
  for (const v of values) {
    if (typeof v !== 'string') continue;
    const t = v.trim().slice(0, MAX_VALUE_LEN);
    if (!t) continue;
    const key = t.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    cleaned.push(t);
    if (cleaned.length >= MAX_VALUES) break;
  }
  return cleaned;
}

/**
 * Comprueba si una configuración de portada es publicable.
 * Requiere: enabled, coverImage, y (slogan o story).
 * @param {object|null} config
 * @returns {boolean}
 */
function isCoverPagePublishable(config) {
  if (!config || config.enabled !== true) return false;
  if (!config.coverImage) return false;
  if (!config.slogan && !config.story) return false;
  return true;
}

/**
 * Resuelve la URL de imagen de portada con fallback.
 * @param {object} config
 * @param {object} restaurant
 * @returns {string|null}
 */
function resolveCoverImage(config, restaurant) {
  if (config.coverImage) return config.coverImage;
  if (restaurant.bannerUrl) return restaurant.bannerUrl;
  if (restaurant.logoUrl) return restaurant.logoUrl;
  return null;
}

/**
 * Resuelve la URL del CTA.
 * @param {string|null} ctaUrl
 * @param {string} slug
 * @returns {string}
 */
function resolveCtaUrl(ctaUrl, slug) {
  if (ctaUrl) return ctaUrl;
  return `/m/${slug}`;
}

/**
 * Resuelve el enlace de WhatsApp.
 * @param {object} restaurant
 * @returns {string|null}
 */
function resolveWhatsappHref(restaurant) {
  const phone = restaurant.phone || restaurant.whatsapp || '';
  if (!phone) return null;
  const digits = String(phone).replace(/[^\d+]/g, '');
  if (!digits) return null;
  return `https://wa.me/${digits}?text=Hola,%20vi%20tu%20portada%20y%20quiero%20pedir`;
}

/**
 * Construye el modelo de vista (VM) para renderizar la portada.
 * @param {object} restaurant
 * @param {object} [opts] - { nowMs }
 * @returns {object|null}
 */
function buildCoverPageViewModel(restaurant, opts = {}) {
  const config = resolveCoverPage(restaurant);
  if (!config || !isCoverPagePublishable(config)) return null;

  const slug = restaurant.slug || restaurant.id || '';
  const coverImage = resolveCoverImage(config, restaurant);
  const ctaUrl = resolveCtaUrl(config.ctaUrl, slug);
  const whatsappHref = resolveWhatsappHref(restaurant);

  // Estado abierto/cerrado (reutiliza lógica de openStatus si existe, sino simple)
  let status = { isOpen: null, reason: 'Sin horario', badgeClass: 'closed' };
  if (config.showHours && restaurant.scheduleActiveHours) {
    // Aquí se integraría con computeOpenStatus del menú; por ahora simple
    status = { isOpen: true, reason: 'Abierto', badgeClass: 'open' };
  } else if (config.showHours) {
    status = { isOpen: null, reason: 'Sin horario', badgeClass: 'unknown' };
  }

  const values = config.values.map(v => ({
    text: v,
    badgeClass: `cover-value-${v.toLowerCase().replace(/[^a-z0-9]/g, '-')}`
  }));

  return {
    // Meta
    slug,
    canonical: `/m/${slug}`,
    title: `${restaurant.name || 'Mi restaurante'} — Portada · ScanGo`,
    description: config.slogan || restaurant.name || 'Mi restaurante',
    noindex: config.noindex,

    // Contenido
    coverImage,
    restaurantName: restaurant.name || 'Mi restaurante',
    slogan: config.slogan || '',
    story: config.story || '',
    values,

    // Estado
    status,

    // Enlaces
    ctaHref: ctaUrl,
    ctaText: config.ctaText,
    whatsappHref,
    skipHref: `/m/${slug}`,

    // Sucursales
    locations: (restaurant.branches || []).map(b => ({
      name: b.name || 'Sucursal',
      address: b.address || '',
      phone: b.phone || '',
      menuHref: `/m/${slug}?branch=${b.slug || b.id || ''}`
    }))
  };
}

module.exports = {
  resolveCoverPage,
  sanitizeCoverPage: (raw) => {
    if (!raw || typeof raw !== 'object') return {};
    return {
      enabled: Boolean(raw.enabled),
      coverImage: sanitizeString(raw.coverImage, 2000),
      slogan: sanitizeString(raw.slogan, MAX_SLOGAN_LEN),
      story: sanitizeString(raw.story, MAX_STORY_LEN),
      values: sanitizeValues(raw.values),
      noindex: Boolean(raw.noindex),
      ctaText: sanitizeString(raw.ctaText, MAX_CTA_LEN),
      ctaUrl: sanitizeUrl(raw.ctaUrl),
      showHours: raw.showHours !== false,
      showWhatsApp: raw.showWhatsApp !== false,
      showLocations: raw.showLocations !== false
    };
  },
  isCoverPagePublishable,
  resolveCoverImage,
  resolveCtaUrl,
  resolveWhatsappHref,
  buildCoverPageViewModel,
  MAX_VALUES,
  MAX_VALUE_LEN,
  MAX_SLOGAN_LEN,
  MAX_STORY_LEN,
  MAX_CTA_LEN,
  DEFAULT_CTA_TEXT
};
