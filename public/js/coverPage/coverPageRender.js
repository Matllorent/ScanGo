/**
 * public/js/coverPage/coverPageRender.js
 * ──────────────────────────────────────
 * Render DOM de la portada de restaurante.
 * 100% DOM API (createElement, textContent, setAttribute).
 * Cero innerHTML con datos. Cero on*= (usa data-js-* + dom-bindings).
 * Importable en Node para tests.
 */

const escapeHtml = require('../utils/escapeHtmlBrowser');

// ── Seleccionar elementos del DOM ───────────────────────────────────────

function _id(id) {
  return document.getElementById(id);
}

/**
 * Renderiza la portada en el DOM usando el view model del servidor.
 * @param {object} vm - view model de buildCoverPageViewModel
 * @param {object} [opts]
 * @param {string} [opts.themeClass] - clase CSS del tema
 */
function renderCoverPage(vm, opts = {}) {
  if (!vm) return;

  const themeClass = opts.themeClass || 'theme-emerald';
  document.body.className = `cover-page ${themeClass}`;

  // Hero / imagen
  const hero = _create('section', { class: 'cover-hero' });
  if (vm.coverImage) {
    const img = _create('img', {
      src: vm.coverImage,
      alt: escapeHtml(`Portada de ${vm.restaurantName}`),
      class: 'cover-hero-img',
      loading: 'lazy',
      decoding: 'async',
      width: '1200',
      height: '675'
    });
    hero.appendChild(img);
  } else {
    const placeholder = _create('div', {
      class: 'cover-hero-placeholder'
    }, 'Imagen de portada');
    hero.appendChild(placeholder);
  }

  // Overlay con contenido
  const overlay = _create('div', { class: 'cover-overlay' });

  // Header con badge y skip
  const header = _create('div', { class: 'cover-header' });

  if (vm.status) {
    const badge = _create('span', {
      class: `cover-badge cover-badge--${vm.status.badgeClass}`
    });
    badge.textContent = `${vm.status.isOpen === true ? '🟢' : vm.status.isOpen === false ? '🔴' : '⚪'} ${escapeHtml(vm.status.reason || vm.status.reason)}`;
    header.appendChild(badge);
  }

  const skipBtn = _create('a', {
    href: vm.skipHref,
    class: 'cover-skip-btn'
  }, 'Saltar a menú');
  header.appendChild(skipBtn);
  overlay.appendChild(header);

  // Cuerpo
  const body = _create('div', { class: 'cover-body' });

  const title = _create('h1', { class: 'cover-title' }, vm.restaurantName);
  body.appendChild(title);

  if (vm.slogan) {
    const slogan = _create('p', { class: 'cover-slogan' }, vm.slogan);
    body.appendChild(slogan);
  }

  // Valores
  if (vm.values && vm.values.length) {
    const valuesContainer = _create('div', { class: 'cover-values' });
    vm.values.forEach(v => {
      const pill = _create('span', {
        class: `cover-value-pill ${escapeHtml(v.badgeClass)}`
      }, v.text);
      valuesContainer.appendChild(pill);
    });
    body.appendChild(valuesContainer);
  }

  // Historia
  if (vm.story) {
    const story = _create('p', { class: 'cover-story' }, vm.story);
    body.appendChild(story);
  }

  // Acciones
  const actions = _create('div', { class: 'cover-actions' });

  const cta = _create('a', {
    href: vm.ctaHref,
    class: 'cover-cta-primary'
  }, vm.ctaText);
  actions.appendChild(cta);

  if (vm.whatsappHref) {
    const wa = _create('a', {
      href: vm.whatsappHref,
      class: 'cover-cta-whatsapp',
      target: '_blank',
      rel: 'noopener'
    }, '💬 Pedir por WhatsApp');
    actions.appendChild(wa);
  }

  body.appendChild(actions);

  // Meta
  const meta = _create('div', { class: 'cover-meta' });
  if (vm.locations && vm.locations.length) {
    const locCount = _create('span');
    locCount.textContent = `${vm.locations.length} sucursal${vm.locations.length !== 1 ? 'es' : ''}`;
    meta.appendChild(locCount);
  }
  body.appendChild(meta);

  overlay.appendChild(body);
  hero.appendChild(overlay);
  document.body.appendChild(hero);

  // Sucursales (separado del hero)
  if (vm.locations && vm.locations.length) {
    renderLocations(vm.locations);
  }

  // Marcar como renderizado
  document.body.dataset.coverRendered = 'true';
}

/**
 * Renderiza la sección de sucursales debajo del hero.
 * @param {Array} locations
 */
function renderLocations(locations) {
  const wrapper = _create('div', { class: 'cover-locations-wrapper' });
  const container = _create('div', { class: 'cover-container' });

  const title = _create('h3', { class: 'cover-locations-title' }, 'Sucursales');
  container.appendChild(title);

  const list = _create('div', { class: 'cover-locations' });
  locations.forEach(loc => {
    const item = _create('div', { class: 'cover-location' });

    const name = _create('strong');
    name.textContent = loc.name;
    item.appendChild(name);

    const addr = _create('div');
    addr.textContent = loc.address;
    item.appendChild(addr);

    if (loc.phone) {
      const phone = _create('div');
      phone.textContent = loc.phone;
      item.appendChild(phone);
    }

    const btn = _create('a', {
      href: loc.menuHref,
      class: 'cover-location-btn'
    }, 'Ver menú →');
    item.appendChild(btn);

    list.appendChild(item);
  });

  container.appendChild(title);
  container.appendChild(list);
  wrapper.appendChild(container);
  document.body.appendChild(wrapper);
}

/**
 * Crea un elemento DOM con atributos y texto opcional.
 * @param {string} tag
 * @param {object} [attrs]
 * @param {string} [text]
 * @returns {HTMLElement}
 */
function _create(tag, attrs = {}, text = '') {
  const el = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'class') {
        el.className = v;
      } else if (k === 'style') {
        Object.assign(el.style, v);
      } else {
        el.setAttribute(k, v);
      }
    }
  }
  if (text) el.textContent = text;
  return el;
}

/**
 * Limpia cualquier render previo de portada.
 */
function clearCoverPage() {
  const existing = document.querySelector('.cover-page');
  if (existing) existing.remove();
  const wrapper = document.querySelector('.cover-locations-wrapper');
  if (wrapper) wrapper.remove();
  document.body.className = document.body.className.replace(/cover-page\s*/, '').trim();
  delete document.body.dataset.coverRendered;
}

module.exports = {
  renderCoverPage,
  clearCoverPage,
  _create
};
