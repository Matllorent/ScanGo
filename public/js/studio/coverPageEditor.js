/**
 * public/js/studio/coverPageEditor.js
 * ────────────────────────────────────
 * Editor de la Portada de Restaurante en Studio.
 * Formulario + preview en vivo + guardado vía API.
 * Cero on*=, usa data-js-* + dom-bindings.
 */

import { initCoverPage } from '../menu/coverPage/coverPage.js';

// ── Estado del editor ───────────────────────────────────────────────────
let state = {
  enabled: false,
  coverImage: '',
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
let debounceTimer = null;

// ── Selectores DOM ──────────────────────────────────────────────────────

const sel = {
  toggle: '#cover-toggle-enabled',
  form: '#cover-form',
  inputImage: '#cover-input-image',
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
  preview: '#cover-preview',
  previewImage: '#cover-preview-img',
  previewTitle: '#cover-preview-title',
  previewSlogan: '#cover-preview-slogan',
  previewStory: '#cover-preview-story',
  previewValues: '#cover-preview-values',
  previewBadge: '#cover-preview-badge',
  previewStatus: '#cover-preview-status',
  valuesContainer: '#cover-values-container'
};

// ── Inicialización ──────────────────────────────────────────────────────

/**
 * Inicializa el editor de portada.
 * @param {object} opts - { slug, initialState, onSave }
 */
export function initCoverPageEditor(opts = {}) {
  slug = opts.slug || '';
  state = { ...opts.initialState };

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
  document.querySelectorAll(`${sel.inputImage}, ${sel.inputSlogan}, ${sel.inputStory}, ${sel.inputCtaText}, ${sel.inputCtaUrl}`).forEach(el => {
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
 * Renderiza el preview en vivo.
 */
function _renderPreview() {
  const preview = document.querySelector(sel.preview);
  if (!preview) return;

  const enabled = state.enabled;
  preview.style.display = enabled ? 'block' : 'none';
  if (!enabled) return;

  // Construir VM mínimo para el preview
  const vm = {
    slug,
    restaurantName: document.title || 'Mi restaurante',
    slogan: state.slogan || '',
    story: state.story || '',
    values: state.values.map(v => ({ text: v, badgeClass: `cover-value-${v.toLowerCase().replace(/[^a-z0-9]/g, '-')}` })),
    coverImage: state.coverImage || '',
    ctaText: state.ctaText || 'Ver menú y pedir',
    ctaHref: state.ctaUrl || `/m/${slug}`,
    whatsappHref: null,
    status: {
      isOpen: null,
      reason: 'Sin horario',
      badgeClass: 'unknown'
    },
    locations: []
  };

  // Imagen
  const imgEl = document.querySelector(sel.previewImage);
  if (imgEl) {
    if (state.coverImage) {
      imgEl.src = state.coverImage;
      imgEl.style.display = 'block';
    } else {
      imgEl.style.display = 'none';
    }
  }

  // Título
  const titleEl = document.querySelector(sel.previewTitle);
  if (titleEl) titleEl.textContent = vm.restaurantName;

  // Eslogan
  const sloganEl = document.querySelector(sel.previewSlogan);
  if (sloganEl) {
    sloganEl.textContent = state.slogan || 'Sin eslogan';
    sloganEl.style.display = state.slogan ? 'block' : 'none';
  }

  // Historia
  const storyEl = document.querySelector(sel.previewStory);
  if (storyEl) {
    storyEl.textContent = state.story || 'Sin historia configurada';
    storyEl.style.display = state.story ? 'block' : 'none';
  }

  // Valores
  const valuesEl = document.querySelector(sel.previewValues);
  if (valuesEl) {
    valuesEl.innerHTML = '';
    vm.values.forEach(v => {
      const pill = document.createElement('span');
      pill.className = `cover-value-pill ${v.badgeClass}`;
      pill.textContent = v.text;
      valuesEl.appendChild(pill);
    });
  }

  // Badge
  const badgeEl = document.querySelector(sel.previewBadge);
  if (badgeEl) {
    badgeEl.className = `cover-badge cover-badge--${vm.status.badgeClass}`;
    badgeEl.textContent = `${vm.status.isOpen === true ? '🟢' : vm.status.isOpen === false ? '🔴' : '⚪'} ${vm.status.reason}`;
  }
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
