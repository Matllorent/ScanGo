/**
 * public/js/coverPage/coverPageTheme.js
 * ──────────────────────────────────────
 * Resuelve clases CSS de portada según el tema del restaurante.
 * Módulo puro, cero imports de src/.
 */

// Mapeo de temas de ScanGo a clases CSS de portada
const THEME_MAP = {
  // Clásicos
  'classic': 'theme-classic',
  'emerald': 'theme-emerald',
  'helado-crema': 'theme-helado-crema',
  'helado-fiesta': 'theme-helado-fiesta',
  'helado-menta': 'theme-helado-menta',
  'helado-tropical': 'theme-helado-tropical',
  'helado-pastel': 'theme-helado-pastel',
  'gelateria': 'theme-gelateria',
  'cioccolato': 'theme-cioccolato',
  'bistro-nordico': 'theme-nordico',
  'nordico': 'theme-nordico',
  'fuego': 'theme-fuego',
  'burger': 'theme-burger',
  'veggie': 'theme-veggie',
  'basketball': 'theme-basketball',
  'explosivo': 'theme-explosivo',
  'minimalist': 'theme-minimalist',
  'neon': 'theme-neon',
  'ticker': 'theme-ticker',
  'sticker': 'theme-sticker',
  'delivery': 'theme-delivery',
  'stories': 'theme-stories',
  'bento': 'theme-bento',
  'billboard': 'theme-billboard',
  // Perfumería
  'perfu-farmacia': 'theme-perfu-farmacia',
  'perfu-noir': 'theme-perfu-noir',
  // Eventos
  'wedding': 'theme-wedding',
  'cumple15': 'theme-cumple15',
  'birthday': 'theme-birthday',
  'catering': 'theme-catering'
};

/**
 * Resuelve la clase CSS de tema para la portada.
 * @param {string|null|undefined} theme - tema del restaurante
 * @returns {string} - clase CSS (ej: theme-emerald)
 */
function resolveCoverPageTheme(theme) {
  if (!theme || typeof theme !== 'string') return 'theme-emerald';
  const clean = theme.trim().toLowerCase();
  return THEME_MAP[clean] || 'theme-emerald';
}

module.exports = {
  resolveCoverPageTheme,
  THEME_MAP
};
