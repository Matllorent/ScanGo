/**
 * public/js/coverPage/coverPage.js
 * ────────────────────────────────
 * Comportamiento cliente de la portada (/r/:slug).
 *
 * La portada se renderiza SIEMPRE en el servidor (SSR): este módulo no
 * vuelve a renderizar nada. Solo:
 *   1. Saltea al menú si el comensal ya la vio (localStorage, 30 días)
 *      o si llega con ?mesa/?table/?pedir — y respeta ?portada=1
 *      (intención explícita de verla, p. ej. desde las demos).
 *   2. Marca la portada como vista al tocar un CTA/saltar.
 *   3. Si la foto del hero falla (404/red), la oculta y queda el
 *      degradé del tema (nunca el ícono roto ni el alt suelto).
 *
 * Expone `window.coverPage` (init/isRendered/destroy + router) para
 * uso con data-js-* y dom-bindings. Cero on*=.
 */

import { runRouter, markCoverSkipped, clearCoverSkipped, isCoverSkipped, extractSlugFromPath } from './coverPageRouter.js';

/**
 * Slug actual si la página es una portada (/r/:slug); null en cualquier
 * otra ruta (el módulo solo actúa en /r/, nunca en /m/).
 */
function currentCoverSlug() {
  if (typeof location === 'undefined') return null;
  return extractSlugFromPath(location.pathname);
}

/** Oculta la foto del hero si falló la carga (deja el degradé del tema). */
function guardHeroImage() {
  const hero = document.querySelector('.cover-hero');
  const img = document.querySelector('.cover-hero-img');
  if (!hero || !img) return;
  const hide = () => hero.classList.add('cover-hero--noimg');
  img.addEventListener('error', hide, { once: true });
  // Si el error ya ocurrió antes de que este módulo cargara:
  if (img.complete && img.naturalWidth === 0) hide();
}

/**
 * Inicializa el comportamiento de la portada en /r/:slug.
 * @param {object} [opts]
 * @param {string} [opts.slug]
 * @returns {{skipped: boolean, target: string|null}}
 */
function initCoverPage(opts = {}) {
  const slug = opts.slug || currentCoverSlug();
  if (!slug) return { skipped: false, target: null };

  const decision = runRouter({ slug });
  if (decision.skip && decision.target) {
    markCoverSkipped(slug);
    if (typeof location !== 'undefined') location.replace(decision.target);
    return { skipped: true, target: decision.target };
  }

  guardHeroImage();

  // Al salir por un CTA (menú o sucursal) o por "Saltar", la próxima
  // visita entra directo al menú. El de WhatsApp NO marca (es una
  // salida externa: el comensal puede volver a la portada).
  document.querySelectorAll('[data-cover-nav]').forEach((el) => {
    el.addEventListener('click', () => markCoverSkipped(slug), { once: true });
  });

  if (typeof document !== 'undefined') document.body.dataset.coverRendered = 'true';
  return { skipped: false, target: null };
}

const coverPage = {
  init: initCoverPage,
  isRendered: () => typeof document !== 'undefined' && !!document.body.dataset.coverRendered,
  destroy: () => {
    if (typeof document !== 'undefined') delete document.body.dataset.coverRendered;
  },
  runRouter,
  markCoverSkipped,
  clearCoverSkipped,
  isCoverSkipped,
  extractSlugFromPath
};

if (typeof window !== 'undefined') {
  window.coverPage = coverPage;
  if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', () => initCoverPage(), { once: true });
  } else {
    initCoverPage();
  }
}

export default coverPage;
