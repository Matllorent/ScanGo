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

const { computeOpenStatus, getClosingCountdown } = require('./openStatus');
const { THEME_IDS, LAYOUT_IDS } = require('./themeManifest');
const { buildOpeningHoursFromSchedule } = require('./seoDiscovery');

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
    coverImagePosition: sanitizeCoverPosition(cp.coverImagePosition),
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

const EVENT_THEME_IDS = ['wedding', 'cumple15', 'birthday', 'catering'];

// ── Morfología + punto focal + contenido enriquecido ─────────────────────
// La portada ya no es UN poster para todos: hereda el layout del local
// (body.layout-*) y, en neón, el acento (preset o color libre del dueño),
// igual que el menú. Listas espejo de las del menú (clases CSS existentes).
const NEON_PRESET_KEYS = ['mint', 'cyan', 'magenta', 'amber', 'lime', 'violet'];
const COVER_POSITIONS = ['center', 'top', 'bottom', 'left', 'right'];

/** Punto focal validado por allowlist (nunca texto libre a un style). */
function sanitizeCoverPosition(value) {
  const v = String(value || '').trim().toLowerCase();
  return COVER_POSITIONS.includes(v) ? v : 'center';
}

/** Hex #RRGGBB → "r,g,b" para --neon-rgb (mismo formato que menu.css). */
function hexToRgbTriplet(hex) {
  const m = /^#([0-9a-fA-F]{6})$/.exec(String(hex || '').trim());
  if (!m) return '';
  const n = parseInt(m[1], 16);
  return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`;
}

/** Etiqueta de precio para destacados: moneda del local, sin inventar. */
function formatCoverPrice(price, currency) {
  const n = Number(price);
  if (!Number.isFinite(n) || n < 0) return '';
  if (n === 0) return 'Sin costo';
  const sym = String(currency || '$').trim() || '$';
  return `${sym} ${new Intl.NumberFormat('es-UY', { maximumFractionDigits: n % 1 === 0 ? 0 : 2 }).format(n)}`;
}

/**
 * Destacados de la casa: platos marcados por el dueño (chef), CON foto y
 * disponibles. Misma unión de marcas que el menú (is_chef_recommended en
 * el hero, isChefSpecial/tag chef_special en el badge). Máx 3, orden de carta.
 */
function pickCoverHighlights(restaurant, slug) {
  const dishes = Array.isArray(restaurant.dishes) ? restaurant.dishes : [];
  const out = [];
  for (const d of dishes) {
    if (!d || typeof d !== 'object' || !d.id || !d.name) continue;
    const isChef = d.is_chef_recommended === true || d.isChefSpecial === true
      || (Array.isArray(d.tags) && d.tags.includes('chef_special'));
    if (!isChef) continue;
    const photo = String(d.photoUrl || d.imageUrl || d.image || d.photo || '').trim();
    if (!photo || !/^https?:\/\//i.test(photo) && !photo.startsWith('/')) continue;
    if (d.outOfStock === true || d.soldOutToday === true) continue;
    out.push({
      name: String(d.name),
      photoUrl: photo,
      priceLabel: formatCoverPrice(d.price, restaurant.currency),
      href: `/m/${slug}?dish=${encodeURIComponent(d.id)}`
    });
    if (out.length >= 3) break;
  }
  return out;
}

/** "Cómo llegar": misma regla que el modal del menú (geo exacta o dirección+ciudad). */
function buildCoverDirectionsHref(restaurant) {
  const lat = Number(restaurant.latitude);
  const lng = Number(restaurant.longitude);
  let dest = '';
  if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && (lat !== 0 || lng !== 0)) {
    dest = `${lat},${lng}`;
  } else {
    dest = [restaurant.address, restaurant.city].filter(Boolean).join(', ').trim();
  }
  if (!dest) return '';
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(dest)}`;
}

/**
 * Sociales con las MISMAS reglas que menuHeader: Instagram es handle
 * (se le quita la @), Facebook/TikTok/X solo URL https. Texto, no íconos.
 */
function buildCoverSocials(restaurant) {
  const out = [];
  const ig = String(restaurant.instagram || '').trim().replace(/^@/, '');
  if (ig && !/\s/.test(ig)) out.push({ label: `@${ig}`, href: `https://instagram.com/${ig}` });
  for (const [field, label] of [['facebook', 'Facebook'], ['tiktok', 'TikTok'], ['x', 'X']]) {
    const v = String(restaurant[field] || '').trim();
    if (/^https?:\/\//i.test(v)) out.push({ label, href: v });
  }
  return out;
}

/**
 * Resuelve la clase CSS de tema para la portada (`body.theme-*` de menu.css).
 * Acepta el id crudo ('emerald'), uno ya prefijado ('theme-wedding', como lo
 * guarda la demo de eventos) o basura → fallback 'theme-emerald' (el mismo
 * default del menú). Una sola regla server-side: el cliente ya no mapea temas.
 * @param {any} theme
 * @returns {string}
 */
function resolveCoverPageThemeClass(theme) {
  let id = String(theme || '').trim().toLowerCase();
  if (id.startsWith('theme-')) id = id.slice('theme-'.length);
  if (THEME_IDS.includes(id) || EVENT_THEME_IDS.includes(id)) return `theme-${id}`;
  return 'theme-emerald';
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
  // wa.me exige SOLO dígitos (un '+' inicial rompe el link).
  const digits = String(phone).replace(/\D/g, '');
  if (digits.length < 8) return null;
  return `https://wa.me/${digits}?text=Hola,%20vi%20tu%20portada%20y%20quiero%20pedir`;
}

/**
 * Construye el modelo de vista (VM) para renderizar la portada.
 * @param {object} restaurant
 * @param {object} [opts] - { nowMs, baseUrl } (baseUrl: origen público para URLs absolutas del JSON-LD)
 * @returns {object|null}
 */
function buildCoverPageViewModel(restaurant, opts = {}) {
  const config = resolveCoverPage(restaurant);
  if (!config) return null;

  // Publicable en runtime: imagen resuelta (propia o fallback banner/logo —
  // ese fallback existía pero isCoverPagePublishable lo volvía inalcanzable)
  // más eslogan o historia. El editor de Studio sigue exigiendo la propia.
  const coverImage = resolveCoverImage(config, restaurant);
  if (!coverImage) return null;
  if (!config.slogan && !config.story) return null;

  const slug = restaurant.slug || restaurant.id || '';
  const ctaUrl = resolveCtaUrl(config.ctaUrl, slug);
  const whatsappHref = config.showWhatsApp ? resolveWhatsappHref(restaurant) : null;

  // Estado abierto/cerrado: la MISMA decisión que el menú (computeOpenStatus
  // con el huso del dueño). Sin horario configurado no se afirma nada (null).
  let status = null;
  if (config.showHours) {
    const nowMs = opts.nowMs != null ? Number(opts.nowMs) : Date.now();
    const offset = Number(restaurant.utcOffsetMinutes) || 0;
    const { open, reason, hours } = computeOpenStatus(restaurant, offset, nowMs);
    if (reason === 'open') {
      status = { isOpen: true, reason: 'Abierto ahora', badgeClass: 'open' };
    } else if (reason === 'closed_schedule') {
      status = { isOpen: false, reason: hours ? `Cerrado · ${hours} hs` : 'Cerrado ahora', badgeClass: 'closed' };
    } else if (reason === 'closed_force') {
      status = { isOpen: false, reason: 'Cerrado por el momento', badgeClass: 'closed' };
    }
    // reason 'no_schedule' → status queda null (sin badge, sin inventar)
  }

  const values = config.values.map(v => ({
    text: v,
    badgeClass: `cover-value-${v.toLowerCase().replace(/[^a-z0-9]/g, '-')}`
  }));

  const locations = config.showLocations
    ? (Array.isArray(restaurant.branches) ? restaurant.branches : []).map(b => {
        const digits = String(b.phone || '').replace(/\D/g, '');
        return {
          name: b.name || 'Sucursal',
          address: b.address || '',
          phone: b.phone || '',
          phoneHref: digits.length >= 8 ? `tel:+${digits}` : '',
          menuHref: `/m/${slug}?branch=${encodeURIComponent(b.slug || b.id || '')}`
        };
      })
    : [];

  const name = restaurant.name || 'Mi restaurante';
  const baseUrl = typeof opts.baseUrl === 'string' && /^https?:\/\/[^/]+$/.test(opts.baseUrl.trim())
    ? opts.baseUrl.trim()
    : '';
  // { openingHours, openingHoursSpecification } | null (fuente única SEO)
  const openingHours = buildOpeningHoursFromSchedule(restaurant);
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': restaurant.businessType === 'perfumery' ? 'Store' : 'Restaurant',
    name,
    url: baseUrl ? `${baseUrl}/r/${slug}` : `/r/${slug}`,
    hasMenu: baseUrl ? `${baseUrl}/m/${slug}` : `/m/${slug}`,
    ...(config.story || config.slogan ? { description: config.story || config.slogan } : {}),
    ...(restaurant.address || restaurant.city
      ? {
          address: {
            '@type': 'PostalAddress',
            ...(restaurant.address ? { streetAddress: restaurant.address } : {}),
            ...(restaurant.city ? { addressLocality: restaurant.city } : {}),
            addressCountry: 'UY'
          }
        }
      : {}),
    ...(openingHours ? openingHours : {})
  };

  // Morfología + acento neón (patrón espejo de menuHeader + sanitize):
  // layout válido o classic; en neón manda el color libre (#RRGGBB) y si
  // no, el preset (body.layout-neon.neon-<clave> ya existe en menu.css).
  const _layout = LAYOUT_IDS.includes(restaurant.layout) ? restaurant.layout : 'classic';
  let _neonClass = '';
  let _neonStyleVars = '';
  if (_layout === 'neon') {
    const custom = String(restaurant.neonCustomColor || '').trim();
    const triplet = hexToRgbTriplet(custom);
    if (triplet) {
      _neonStyleVars = `--neon:${custom.toLowerCase()};--neon-rgb:${triplet}`;
    } else {
      const preset = String(restaurant.neonAccent || '').trim().toLowerCase();
      _neonClass = `neon-${NEON_PRESET_KEYS.includes(preset) ? preset : 'mint'}`;
    }
  }

  const _highlights = pickCoverHighlights(restaurant, slug);
  const _directionsHref = buildCoverDirectionsHref(restaurant);
  const _socials = buildCoverSocials(restaurant);
  // Mismo contador que el badge del menú (<60 min para cerrar), gateado por
  // showHours: si el dueño ocultó el horario, no se filtra por otro lado.
  const _closing = config.showHours
    ? getClosingCountdown(restaurant, Number(restaurant.utcOffsetMinutes) || 0, opts.nowMs != null ? Number(opts.nowMs) : Date.now())
    : null;
  const _closingLabel = _closing ? _closing.label : '';

  return {
    // Meta (la portada ES /r/:slug: esa es su URL canónica, no la del menú)
    slug,
    canonical: `/r/${slug}`,
    url: jsonLd.url,
    title: `${name} — Portada · ScanGo`,
    description: config.slogan || name,
    noindex: config.noindex,
    updatedAt: config.updatedAt || restaurant.updatedAt || null,

    // Tema (clase body.theme-* de menu.css, resuelta acá: única regla)
    theme: restaurant.theme || '',
    themeClass: resolveCoverPageThemeClass(restaurant.theme),

    // Morfología: layout del local (body.layout-*) + acento neón si aplica.
    // Layout desconocido → classic (mismo fallback que menuHeader).
    layout: _layout,
    layoutClass: `layout-${_layout}`,
    neonClass: _neonClass,
    neonStyleVars: _neonStyleVars,

    // Contenido enriquecido (solo datos reales del local)
    highlights: _highlights,
    closingLabel: _closingLabel,
    directionsHref: _directionsHref,
    socials: _socials,
    coverImagePosition: config.coverImagePosition,

    // Contenido
    coverImage,
    logoUrl: restaurant.logoUrl || '',
    restaurantName: name,
    slogan: config.slogan || '',
    story: config.story || '',
    values,
    isDemo: restaurant.isDemo === true,

    // Datos del local para la línea de meta (solo lo público)
    address: restaurant.address || '',
    city: restaurant.city || '',
    scheduleText: (restaurant.scheduleEnabled && restaurant.scheduleActiveHours) ? restaurant.scheduleActiveHours : '',

    // Estado (null = sin badge)
    status,

    // Enlaces
    ctaHref: ctaUrl,
    ctaText: config.ctaText,
    whatsappHref,
    skipHref: `/m/${slug}`,

    // Sucursales
    locations,

    // SEO: JSON-LD listo para serializar seguro en el renderer
    jsonLd
  };
}

module.exports = {
  resolveCoverPage,
  sanitizeCoverPage: (raw) => {
    if (!raw || typeof raw !== 'object') return {};
    return {
      // Flags estrictos (=== true): un string 'no'/'yes' no enciende nada,
      // mismo criterio que el resto de los opt-ins del sanitizer.
      enabled: raw.enabled === true,
      coverImage: sanitizeString(raw.coverImage, 2000),
      coverImagePosition: sanitizeCoverPosition(raw.coverImagePosition),
      slogan: sanitizeString(raw.slogan, MAX_SLOGAN_LEN),
      story: sanitizeString(raw.story, MAX_STORY_LEN),
      values: sanitizeValues(raw.values),
      noindex: raw.noindex === true,
      ctaText: sanitizeString(raw.ctaText, MAX_CTA_LEN),
      ctaUrl: sanitizeUrl(raw.ctaUrl),
      showHours: raw.showHours !== false,
      showWhatsApp: raw.showWhatsApp !== false,
      showLocations: raw.showLocations !== false
    };
  },
  isCoverPagePublishable,
  resolveCoverPageThemeClass,
  sanitizeCoverPosition,
  pickCoverHighlights,
  buildCoverDirectionsHref,
  buildCoverSocials,
  formatCoverPrice,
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
