/**
 * public/js/studio/coverPageEditor.js
 * ────────────────────────────────────
 * Editor de la Portada de Restaurante en Studio.
 * Formulario + preview en vivo + guardado vía API.
 * Cero on*=, usa data-js-* + dom-bindings.
 */

// ── Estado del editor ───────────────────────────────────────────────────
let state = {
  enabled: false,
  coverImage: '',
  coverImagePosition: 'center',
  slogan: '',
  story: '',
  values: [],
  noindex: true,
  ctaText: 'Ver menú y pedir',
  ctaUrl: '',
  showHours: true,
  showWhatsApp: true,
  showLocations: true
};

let slug = '';
let restaurantName = 'Mi restaurante';
let debounceTimer = null;

// ── Selectores DOM ──────────────────────────────────────────────────────

const sel = {
  toggle: '#cover-toggle-enabled',
  form: '#cover-form',
  inputImage: '#cover-input-image',
  inputPosition: '#cover-input-position',
  inputSlogan: '#cover-input-slogan',
  inputStory: '#cover-input-story',
  inputCtaText: '#cover-input-cta',
  inputCtaUrl: '#cover-input-cta-url',
  toggleHours: '#cover-toggle-hours',
  toggleWhatsApp: '#cover-toggle-whatsapp',
  toggleLocations: '#cover-toggle-locations',
  toggleNoindex: '#cover-toggle-noindex',
  btnSave: '#cover-btn-save',
  msgSave: '#cover-msg-save',
  // El contenedor REAL del HTML del Studio (la versión anterior buscaba
  // '#cover-preview' y siete ids más que no existían: la preview nunca
  // se renderizaba). Ahora la preview se construye adentro de este nodo.
  preview: '#cover-preview-container',
  valuesContainer: '#cover-values-container'
};

// ── Inicialización ──────────────────────────────────────────────────────

/**
 * Inicializa el editor de portada.
 * @param {object} opts - { slug, initialState, onSave }
 */
export function initCoverPageEditor(opts = {}) {
  slug = opts.slug || '';
  restaurantName = opts.restaurantName || 'Mi restaurante';
  // Defaults primero: un initialState parcial (guardado viejo) no puede
  // dejar `values`/`ctaText` en undefined y romper el render.
  state = {
    enabled: false,
    coverImage: '',
    coverImagePosition: 'center',
    slogan: '',
    story: '',
    values: [],
    noindex: true,
    ctaText: 'Ver menú y pedir',
    ctaUrl: '',
    showHours: true,
    showWhatsApp: true,
    showLocations: true,
    ...(opts.initialState || {})
  };
  if (!Array.isArray(state.values)) state.values = [];
  if (!['center', 'top', 'bottom', 'left', 'right'].includes(state.coverImagePosition)) {
    state.coverImagePosition = 'center';
  }

  _bindEvents();
  _renderForm();
  _renderPreview();

  // Auto-guardar con debounce en los inputs de texto
  _setupAutoSave();
}

/**
 * Vincula eventos de formulario y toggle.
 */
function _bindEvents() {
  const toggleEl = document.querySelector(sel.toggle);
  if (toggleEl) {
    toggleEl.addEventListener('change', (e) => {
      state.enabled = e.target.checked;
      _renderForm();
      _renderPreview();
      _autoSave();
    });
  }

  const inputs = [
    { id: sel.inputImage, key: 'coverImage' },
    { id: sel.inputPosition, key: 'coverImagePosition' },
    { id: sel.inputSlogan, key: 'slogan' },
    { id: sel.inputStory, key: 'story' },
    { id: sel.inputCtaText, key: 'ctaText' },
    { id: sel.inputCtaUrl, key: 'ctaUrl' }
  ];

  inputs.forEach(({ id, key }) => {
    const el = document.querySelector(id);
    if (el) {
      el.addEventListener('input', (e) => {
        state[key] = e.target.value;
        _renderPreview();
        _autoSave();
      });
    }
  });

  // Toggles booleanos
  const bools = [
    { id: sel.toggleHours, key: 'showHours' },
    { id: sel.toggleWhatsApp, key: 'showWhatsApp' },
    { id: sel.toggleLocations, key: 'showLocations' },
    { id: sel.toggleNoindex, key: 'noindex' }
  ];

  bools.forEach(({ id, key }) => {
    const el = document.querySelector(id);
    if (el) {
      el.addEventListener('change', (e) => {
        state[key] = e.target.checked;
        _renderPreview();
        _autoSave();
      });
    }
  });

  // Botón guardar manual
  const btnSave = document.querySelector(sel.btnSave);
  if (btnSave) {
    btnSave.addEventListener('click', _save);
  }

  // Valores (chips)
  _bindValueChips();
}

/**
 * Vincula los chips de valores (máx 3).
 */
function _bindValueChips() {
  const container = document.querySelector(sel.valuesContainer);
  if (!container) return;

  container.addEventListener('click', (e) => {
    const chip = e.target.closest('.cover-value-chip');
    if (!chip) return;

    const value = chip.dataset.value;
    if (!value) return;

    if (chip.classList.contains('selected')) {
      // Deseleccionar
      chip.classList.remove('selected');
      state.values = state.values.filter(v => v !== value);
    } else {
      // Seleccionar (máx 3)
      if (state.values.length >= 3) return;
      chip.classList.add('selected');
      state.values.push(value);
    }

    _renderPreview();
    _autoSave();
  });
}

/**
 * Renderiza el formulario con el estado actual.
 */
function _renderForm() {
  const toggleEl = document.querySelector(sel.toggle);
  if (toggleEl) toggleEl.checked = !!state.enabled;

  const inputs = [
    { id: sel.inputImage, key: 'coverImage' },
    { id: sel.inputPosition, key: 'coverImagePosition' },
    { id: sel.inputSlogan, key: 'slogan' },
    { id: sel.inputStory, key: 'story' },
    { id: sel.inputCtaText, key: 'ctaText' },
    { id: sel.inputCtaUrl, key: 'ctaUrl' }
  ];

  inputs.forEach(({ id, key }) => {
    const el = document.querySelector(id);
    if (el) el.value = state[key] || '';
  });

  const bools = [
    { id: sel.toggleHours, key: 'showHours' },
    { id: sel.toggleWhatsApp, key: 'showWhatsApp' },
    { id: sel.toggleLocations, key: 'showLocations' },
    { id: sel.toggleNoindex, key: 'noindex' }
  ];

  bools.forEach(({ id, key }) => {
    const el = document.querySelector(id);
    if (el) el.checked = state[key] !== false;
  });

  // Habilitar/deshabilitar formulario según enabled
  const disabled = !state.enabled;
  document.querySelectorAll(`${sel.inputImage}, ${sel.inputPosition}, ${sel.inputSlogan}, ${sel.inputStory}, ${sel.inputCtaText}, ${sel.inputCtaUrl}`).forEach(el => {
    el.disabled = disabled;
  });
  document.querySelectorAll(`${sel.toggleHours}, ${sel.toggleWhatsApp}, ${sel.toggleLocations}, ${sel.toggleNoindex}`).forEach(el => {
    el.disabled = disabled;
  });

  // Render chips
  _renderValueChips();

  // Botón guardar
  const btnSave = document.querySelector(sel.btnSave);
  if (btnSave) {
    const publishable = state.enabled && state.coverImage && (state.slogan || state.story);
    btnSave.disabled = disabled || !publishable;
  }
}

/**
 * Renderiza los chips de valores seleccionados.
 */
function _renderValueChips() {
  const container = document.querySelector(sel.valuesContainer);
  if (!container) return;

  const allValues = ['Tradición', 'Calidad', 'Familiar', 'Artesanal', 'Barrio', 'Moderno', 'Acogedor', 'Elegante'];
  container.innerHTML = '';

  allValues.forEach(v => {
    const chip = document.createElement('span');
    chip.className = `cover-value-chip ${state.values.includes(v) ? 'selected' : ''}`;
    chip.dataset.value = v;
    chip.textContent = v;
    chip.setAttribute('role', 'button');
    chip.setAttribute('tabindex', '0');
    container.appendChild(chip);
  });
}

/**
 * Renderiza la preview en vivo construyendo el DOM adentro del
 * contenedor real (#cover-preview-container), con las MISMAS clases
 * que la portada pública SSR (.cover-hero/.cover-title/.cover-value-pill…)
 * así lo que se ve en el Studio es lo que ve el comensal.
 * 100% DOM API (createElement/textContent), cero innerHTML con datos.
 */
function _renderPreview() {
  const preview = document.querySelector(sel.preview);
  if (!preview) return;
  if (!state.enabled) {
    preview.replaceChildren();
    return;
  }

  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  };

  // Marco de la preview: recorta el conjunto como una tarjeta del panel.
  preview.replaceChildren();
  preview.style.borderRadius = '16px';
  preview.style.overflow = 'hidden auto';
  preview.style.maxHeight = '420px';
  preview.style.background = 'var(--bg-chalkboard, #151D1A)';

  const root = el('div', 'cover-page');

  // Hero con foto (o placeholder del tema si todavía no hay imagen)
  const hero = el('section', 'cover-hero');
  if (state.showHours) {
    const badge = el('span', 'cover-badge cover-badge--unknown');
    badge.appendChild(el('span', 'cover-badge-dot'));
    badge.appendChild(document.createTextNode('Sin horario'));
    hero.appendChild(badge);
  }
  if (state.coverImage) {
    const img = el('img', 'cover-hero-img');
    img.src = state.coverImage;
    img.style.objectPosition = state.coverImagePosition || 'center';
    img.alt = '';
    img.loading = 'lazy';
    img.decoding = 'async';
    img.addEventListener('error', () => hero.classList.add('cover-hero--noimg'), { once: true });
    hero.appendChild(img);
  } else {
    hero.appendChild(el('div', 'cover-hero-placeholder'));
  }
  hero.appendChild(el('div', 'cover-hero-fade'));
  root.appendChild(hero);

  // Cuerpo
  const main = el('div', 'cover-main');
  main.appendChild(el('h1', 'cover-title', restaurantName));
  if (state.slogan) main.appendChild(el('p', 'cover-slogan', state.slogan));
  if (Array.isArray(state.values) && state.values.length) {
    const values = el('div', 'cover-values');
    state.values.forEach(v => values.appendChild(el('span', 'cover-value-pill', v)));
    main.appendChild(values);
  }
  if (state.story) main.appendChild(el('p', 'cover-story', state.story));

  const actions = el('div', 'cover-actions');
  actions.appendChild(el('span', 'cover-cta-primary', state.ctaText || 'Ver menú y pedir'));
  if (state.showWhatsApp) actions.appendChild(el('span', 'cover-cta-whatsapp', 'Pedir por WhatsApp'));
  main.appendChild(actions);
  root.appendChild(main);

  preview.appendChild(root);
}

/**
 * Auto-guardar con debounce.
 */
function _setupAutoSave() {
  // Ya se llama en los event listeners
}

/**
 * Llama al auto-guardar con debounce.
 */
function _autoSave() {
  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    _save();
  }, 1500);
}

/**
 * Expone API pública para uso desde HTML inline (data-js-*) en studio.html.
 */
if (typeof window !== 'undefined') {
  window.coverPageEditor = {
    init: initCoverPageEditor,
    updateField: (key, value) => {
      state[key] = value;
      _renderPreview();
      _autoSave();
    },
    toggleEnabled: (checked) => {
      state.enabled = checked;
      _renderForm();
      _renderPreview();
      _autoSave();
    },
    save: _save
  };
}

/**
 * Guarda la configuración vía API.
 */
async function _save() {
  if (!state.enabled) return;

  const btnSave = document.querySelector(sel.btnSave);
  const msgSave = document.querySelector(sel.msgSave);

  const originalText = btnSave ? btnSave.textContent : '';
  if (btnSave) {
    btnSave.textContent = 'Guardando...';
    btnSave.disabled = true;
  }

  try {
    const res = await fetch('/api/studio/cover-page', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(state)
    });

    if (res.ok) {
      const data = await res.json();
      if (msgSave) {
        msgSave.textContent = 'Guardado';
        msgSave.style.color = '#10b981';
        setTimeout(() => { msgSave.textContent = ''; }, 2000);
      }
    } else {
      const err = await res.json().catch(() => ({}));
      if (msgSave) {
        msgSave.textContent = err.error || 'Error al guardar';
        msgSave.style.color = '#dc2626';
      }
    }
  } catch (e) {
    if (msgSave) {
      msgSave.textContent = 'Error de red';
      msgSave.style.color = '#dc2626';
    }
  } finally {
    if (btnSave) {
      btnSave.disabled = false;
      btnSave.textContent = originalText;
    }
  }
}

