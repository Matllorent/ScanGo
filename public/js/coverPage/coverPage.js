/**
 * public/js/coverPage/coverPage.js
 * ────────────────────────────────
 * Módulo raíz de la portada de restaurante.
 * Expone en window.coverPage para uso con data-js-* y dom-bindings.
 * Importado por menu-modules.js o directo en menu.html cuando hay portada.
 */

import { runRouter, markCoverSkipped, extractSlugFromPath } from './coverPageRouter.js';
import { renderCoverPage, clearCoverPage } from './coverPageRender.js';
import { resolveCoverPageTheme } from './coverPageTheme.js';

/**
 * Inicializa la portada en el menú público.
 * Se llama al cargar /r/:slug.
 * @param {object} [opts]
 * @param {string} [opts.slug] - slug del restaurante
 * @param {string} [opts.themeClass] - clase CSS del tema (si ya se conoce)
 * @param {object} [opts.vm] - view model si ya viene del servidor (SSR)
 * @param {Function} [opts.fetchVM] - función para obtener VM vía API (/api/cover-page/:slug)
 */
async function initCoverPage(opts = {}) {
  const slug = opts.slug || extractSlugFromPath(typeof location !== 'undefined' ? location.pathname : '');
  if (!slug) return;

  // 1. Ejecutar router (¿saltar o mostrar?)
  const decision = runRouter({ slug });
  if (decision.skip && decision.target) {
    // Marcar como saltado para no mostrar de nuevo
    markCoverSkipped(slug);
    // Redirigir
    if (typeof location !== 'undefined') {
      location.replace(decision.target);
    }
    return { skipped: true, target: decision.target };
  }

  // 2. Obtener VM: del servidor (SSR) o vía API
  let vm = opts.vm;
  if (!vm && opts.fetchVM) {
    try {
      const res = await opts.fetchVM(slug);
      if (res && res.vm) vm = res.vm;
    } catch {
      // Fall-open: si falla la API, no mostrar portada
    }
  }

  if (!vm) return { skipped: false, target: null };

  // 3. Resolver tema
  const themeClass = opts.themeClass || resolveCoverPageTheme(vm.theme || 'emerald');

  // 4. Limpiar render previo y renderizar
  clearCoverPage();
  renderCoverPage(vm, { themeClass });

  // 5. Configurar event listeners para CTA y skip
  _setupListeners(vm);

  return { skipped: false, target: null, vm };
}

/**
 * Configura listeners de clic para CTA y skip (usando data-js-* patrón).
 * @param {object} vm
 */
function _setupListeners(vm) {
  // El botón "Saltar a menú" marca como visto y navega
  const skipBtns = document.querySelectorAll('.cover-skip-btn, .cover-skip');
  skipBtns.forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      markCoverSkipped(vm.slug);
      if (vm.skipHref) {
        location.href = vm.skipHref;
      }
    });
  });

  // El CTA principal navega al menú (si no es un enlace externo)
  const ctas = document.querySelectorAll('.cover-cta-primary');
  ctas.forEach(btn => {
    btn.addEventListener('click', (e) => {
      // Si el enlace es relativo, navegar normalmente
      // Si es externo, dejar que el navegador lo maneje
      if (btn.getAttribute('href') && !btn.getAttribute('href').startsWith('http')) {
        // Navegación normal, el navegador la maneja
      }
    });
  });
}

/**
 * Verifica si la portada está renderizada.
 * @returns {boolean}
 */
function isCoverRendered() {
  return !!document.body.dataset.coverRendered;
}

/**
 * Limpia la portada del DOM.
 */
function destroyCoverPage() {
  clearCoverPage();
}

const coverPage = {
  init: initCoverPage,
  isRendered: isCoverRendered,
  destroy: destroyCoverPage,
  runRouter,
  markCoverSkipped,
  isCoverSkipped,
  resolveCoverPageTheme
};

if (typeof window !== 'undefined') {
  window.coverPage = coverPage;
  // Auto-inicializar la portada al cargar la página /r/:slug.
  // Ejecuta el router del cliente (saltar si hay ?mesa/?table/?pedir o ya se vio),
  // obtiene el VM y renderiza con listeners de skip/CTA.
  window.addEventListener('DOMContentLoaded', () => {
    initCoverPage();
  });
}

export default coverPage;
