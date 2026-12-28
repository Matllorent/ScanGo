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

    // Parámetros que saltan la portada y van directo al menú. Se CONSERVAN
    // todos (el menú necesita ?mesa= para el carrito grupal, ?branch=, etc.).
    if (params.has('mesa') || params.has('table') || params.has('pedir')) {
      const slug = u.pathname.replace(/^\/(?:r|m)\//, '').replace(/\/$/, '');
      return `/m/${slug}${u.search}`;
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
    if (localStorage.getItem(`scango_cover_skipped_${slug}`) !== 'true') return false;
    // La marca vence a los 30 días (markCoverSkipped guarda la expiración):
    // vencida, la portada vuelve a mostrarse una vez.
    const exp = Number(localStorage.getItem(`scango_cover_skipped_${slug}_exp`));
    if (Number.isFinite(exp) && exp > 0 && Date.now() > exp) {
      localStorage.removeItem(`scango_cover_skipped_${slug}`);
      localStorage.removeItem(`scango_cover_skipped_${slug}_exp`);
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Limpia la marca de "ya saltó" (p. ej. cuando el comensal pide ver la
 * portada explícitamente con ?portada=1).
 * @param {string} slug
 */
function clearCoverSkipped(slug) {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(`scango_cover_skipped_${slug}`);
    localStorage.removeItem(`scango_cover_skipped_${slug}_exp`);
  } catch {
    /* silent */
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
    // Juntar las claves ANTES de borrar: removeItem desplaza los índices.
    const keys = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith('scango_cover_skipped_') && key.endsWith('_exp')) keys.push(key);
    }
    for (const key of keys) {
      const exp = Number(localStorage.getItem(key));
      if (!isNaN(exp) && now > exp) {
        localStorage.removeItem(key.replace('_exp', ''));
        localStorage.removeItem(key);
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

  // 0. Intención explícita de ver la portada (?portada=1, p. ej. el botón
  //    "Ver portada" de las demos): gana siempre y limpia la marca, para
  //    que mirar la demo dos veces no termine en un redirect sorpresa.
  try {
    const u0 = new URL(location.href);
    if (u0.searchParams.has('portada')) {
      clearCoverSkipped(slug);
      return { skip: false, target: null };
    }
  } catch { /* sin URL válida seguimos el flujo normal */ }

  // 1. Si hay parámetros de salto directo (?mesa, ?table, ?pedir)
  const skipTarget = resolveSkipTarget(location.href);
  if (skipTarget) {
    return { skip: true, target: skipTarget };
  }

  // 2. Si ya saltó/vio la portada antes (localStorage, con expiración)
  if (isCoverSkipped(slug)) {
    const u = new URL(location.href);
    u.searchParams.delete('portada');
    const query = u.searchParams.toString();
    return { skip: true, target: `/m/${slug}${query ? `?${query}` : ''}` };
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

export {
  runRouter,
  resolveSkipTarget,
  isCoverSkipped,
  markCoverSkipped,
  clearCoverSkipped,
  extractSlugFromPath
};
