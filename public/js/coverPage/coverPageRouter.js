/**
 * public/js/coverPage/coverPageRouter.js
 * ──────────────────────────────────────
 * Router de la portada de restaurante.
 * Detecta parámetros de URL y decide si mostrar la portada o saltar directo al menú.
 * Módulo ES, cero imports de src/, cero I/O de red.
 */

/**
 * Verifica si la URL actual tiene parámetros que exijan saltar la portada.
 * @param {string} [url] - URL completa (default: location.href)
 * @returns {string|null} - URL de destino para saltar, o null si se muestra la portada
 */
function resolveSkipTarget(url = typeof location !== 'undefined' ? location.href : '') {
  try {
    const u = new URL(url);
    const params = u.searchParams;

    // Parámetros que saltan la portada y van directo al menú
    if (params.has('mesa') || params.has('table') || params.has('pedir')) {
      const slug = u.pathname.replace(/^\/r\//, '').replace(/\/$/, '');
      const remaining = [...params.entries()]
        .filter(([k]) => k !== 'mesa' && k !== 'table' && k !== 'pedir')
        .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
        .join('&');
      const query = remaining ? `?${remaining}` : '';
      return `/m/${slug}${query}`;
    }

    return null;
  } catch {
    return null;
  }
}

/**
 * Verifica si el comensal ya saltó la portada previamente (localStorage).
 * @param {string} slug - slug del restaurante
 * @returns {boolean}
 */
function isCoverSkipped(slug) {
  if (typeof localStorage === 'undefined') return false;
  try {
    return localStorage.getItem(`scango_cover_skipped_${slug}`) === 'true';
  } catch {
    return false;
  }
}

/**
 * Marca que el comensal saltó la portada (no mostrarla de nuevo por 30 días).
 * @param {string} slug
 */
function markCoverSkipped(slug) {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(`scango_cover_skipped_${slug}`, 'true');
    // Expiración en 30 días (ms)
    const expires = Date.now() + 30 * 24 * 60 * 60 * 1000;
    localStorage.setItem(`scango_cover_skipped_${slug}_exp`, String(expires));
  } catch {
    /* silent */
  }
}

/**
 * Limpia marcas expiradas de localStorage.
 */
function purgeExpiredSkips() {
  if (typeof localStorage === 'undefined') return;
  try {
    const now = Date.now();
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith('scango_cover_skipped_') && key.endsWith('_exp')) {
        const exp = Number(localStorage.getItem(key));
        if (!isNaN(exp) && now > exp) {
          const slugKey = key.replace('_exp', '');
          localStorage.removeItem(slugKey);
          localStorage.removeItem(key);
        }
      }
    }
  } catch {
    /* silent */
  }
}

/**
 * Ejecuta la lógica de router de portada.
 * Debe llamarse al cargar la página /r/:slug.
 * @param {object} [opts]
 * @param {string} [opts.slug] - slug del restaurante (se extrae de location si no se pasa)
 * @param {Function} [opts.onSkip] - callback con la URL de destino cuando se debe saltar
 * @param {Function} [opts.onShow] - callback cuando se debe mostrar la portada
 * @returns {object} - { skip: boolean, target: string|null }
 */
function runRouter(opts = {}) {
  if (typeof location === 'undefined') {
    return { skip: false, target: null };
  }

  purgeExpiredSkips();

  const slug = opts.slug || extractSlugFromPath(location.pathname);
  if (!slug) return { skip: false, target: null };

  // 1. Si hay parámetros de salto directo (?mesa, ?table, ?pedir)
  const skipTarget = resolveSkipTarget(location.href);
  if (skipTarget) {
    return { skip: true, target: skipTarget };
  }

  // 2. Si ya saltó la portada antes (localStorage)
  if (isCoverSkipped(slug)) {
    const u = new URL(location.href);
    const params = [...u.searchParams.entries()]
      .filter(([k]) => k !== 'mesa' && k !== 'table' && k !== 'pedir')
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
      .join('&');
    const query = params ? `?${params}` : '';
    return { skip: true, target: `/m/${slug}${query}` };
  }

  return { skip: false, target: null };
}

/**
 * Extrae el slug de la ruta /r/:slug
 * @param {string} pathname
 * @returns {string|null}
 */
function extractSlugFromPath(pathname) {
  const match = pathname.match(/^\/r\/([^/?]+)/);
  return match ? match[1] : null;
}

module.exports = {
  runRouter,
  resolveSkipTarget,
  isCoverSkipped,
  markCoverSkipped,
  extractSlugFromPath
};
