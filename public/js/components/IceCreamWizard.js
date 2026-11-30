/**
 * IceCreamWizard.js
 * Armador de helado artesanal en una sola pantalla (ScanGo).
 *
 * ─ Divulgación progresiva (una vista, sin pasos a ciegas) ────────────────────
 *  1. Tamaño     → tarjetas seleccionables (de individual a familiar)
 *  2. Sabores    → recién aparece al elegir tamaño: tarjetas tocables con
 *                  contador en vivo y chips de categoría data-driven (sólo las
 *                  categorías que EXISTEN en la carta)
 *  3. Toppings   → recién aparece al elegir tamaño, agrupados en toppings y salsas
 *
 * Una barra inferior fija muestra el resumen y el total en todo momento, con el
 * botón "Agregar". Antes el resumen y el precio recién aparecían en el 3er paso.
 *
 * Se integra al carrito del menú público con desglose completo.
 */

import { ICE_CREAM_CONTAINERS, ICE_CREAM_PRESETS, ICE_CREAM_TOPPINGS } from './IceCreamPresets.js';
import { escapeHtml } from '/js/utils/escapeHtmlBrowser.js';

/** Emoji por balde de categoría de sabor (los baldes desconocidos caen al default). */
const FLAVOR_EMOJI = {
  'Chocolates': '🍫',
  'Dulces de Leche': '🍮',
  'Cremas': '🍦',
  'Frutales': '🍓',
  'Especiales': '✨',
  'Carta de la Casa': '📋'
};

/** Orden estable de los baldes conocidos (los extra se agregan al final). */
const KNOWN_BUCKETS = ['Chocolates', 'Dulces de Leche', 'Cremas', 'Frutales', 'Especiales', 'Carta de la Casa'];

/** Promociones de temporada que el dueño puede activar (opcional).
 * Cada una tiene un código, nombre, descuento % y fechas válidas.
 * El wizard la aplica al total si la fecha actual cae dentro del rango.
 */
export const ICE_CREAM_SEASONAL_PROMOS = [
  {
    id: 'verano_2026',
    name: '🌤️ Verano 2026',
    percent: 15,
    startsAt: '2026-12-01',
    endsAt: '2027-03-31'
  },
  {
    id: 'invierno_2026',
    name: '❄️ Invierno 2026',
    percent: 10,
    startsAt: '2026-06-01',
    endsAt: '2026-08-31'
  }
];

/** Combos familiares pre-armados (opcional, del dueño).
 * Cada uno define cantidad de sabores fija, precio cerrado y descripción.
 * Se muestran como alternativa al armado a medida cuando hay ≥1 contenedor familiar.
 */
export const ICE_CREAM_FAMILY_COMBOS = [
  {
    id: 'combo_familiar_4',
    name: 'Combo Familiar 4 Sabores',
    desc: '4 gustos a elegir en pote 1kg + topping de regalo',
    containerId: 'demo_cont_familiar',
    flavors: 4,
    toppingsIncluded: 1,
    percentDiscount: 0,
    badge: '👨‍👩‍👧‍👦 Familiar'
  },
  {
    id: 'combo_duo',
    name: 'Combo Duo',
    desc: '2 sabores en 2 cucuruchos artesanales',
    containerId: 'demo_cont_cucurucho',
    flavors: 2,
    toppingsIncluded: 0,
    percentDiscount: 5,
    badge: '👥 Duo'
  }
];

export class IceCreamWizard {
  constructor(options = {}) {
    this.currency = options.currency || '$';
    this.onAddToCart = options.onAddToCart || (() => {});
    this.customFlavors = options.customFlavors || null; // Sabores reales cargados por el restaurante
    // Tamaños y toppings del dueño (sanitizados por el backend). Sin ellos,
    // el wizard usa los defaults de IceCreamPresets.js (nunca queda vacío).
    this.customContainers = Array.isArray(options.customContainers) && options.customContainers.length
      ? options.customContainers
      : null;
    this.customToppings = Array.isArray(options.customToppings) && options.customToppings.length
      ? options.customToppings
      : null;
    // Promociones de temporada del dueño (opcional). Si no vienen, caemos a
    // los defaults de ICE_CREAM_SEASONAL_PROMOS.
    this.seasonalPromos = Array.isArray(options.seasonalPromos) && options.seasonalPromos.length
      ? options.seasonalPromos
      : ICE_CREAM_SEASONAL_PROMOS;
    // Combos familiares del dueño (opcional).
    this.familyCombos = Array.isArray(options.familyCombos) && options.familyCombos.length
      ? options.familyCombos
      : ICE_CREAM_FAMILY_COMBOS;

    // Estado del armador. Arranca SIN tamaño ni sabores: el flujo es
    // "elegí el tamaño → recién ahí aparecen sabores y toppings" (menos ruido).
    this.selectedContainer = null;
    this.sizeChosen = false;
    this.selectedFlavors = {};   // { flavorId: 1 }
    this.selectedToppings = {};  // { toppingId: 1 }
    this.activeFlavorCat = 'ALL';
    this.activeDietFilter = 'ALL'; // ALL | NOTACC | VEGAN
    this.selectedCombo = null;   // combo familiar elegido (si aplica)

    this.initDOM();
  }

  getFlavorsList() {
    if (this.customFlavors && this.customFlavors.length > 0) {
      return this.customFlavors;
    }
    return ICE_CREAM_PRESETS;
  }

  getContainers() {
    return this.customContainers || ICE_CREAM_CONTAINERS;
  }

  getToppingsList() {
    return this.customToppings || ICE_CREAM_TOPPINGS;
  }

  findTopping(toppingId) {
    return this.getToppingsList().find(t => t.id === toppingId);
  }

  /** Agrupación por kind ('salsa' aparte); los defaults viejos usan el prefijo del id. */
  getToppingGroups() {
    const list = this.getToppingsList();
    const isSalsa = (t) => t.kind === 'salsa' || String(t.id || '').startsWith('salsa');
    return [
      { title: 'Toppings', items: list.filter(t => !isSalsa(t)) },
      { title: 'Salsas', items: list.filter(isSalsa) }
    ];
  }

  /** Baldes de categoría realmente presentes en la carta (nunca chips vacíos). */
  getFlavorBuckets() {
    const present = new Set(this.getFlavorsList().map(f => f.categoryName || 'Carta de la Casa'));
    const known = KNOWN_BUCKETS.filter(b => present.has(b));
    const extra = Array.from(present).filter(b => !KNOWN_BUCKETS.includes(b));
    return [...known, ...extra];
  }

  getTotalSelectedFlavorsCount() {
    return Object.keys(this.selectedFlavors).length;
  }

  /** Promoción de temporada activa según la fecha actual (inyectable para tests). */
  getActiveSeasonalPromo(nowMs = Date.now()) {
    const now = new Date(nowMs);
    for (const p of this.seasonalPromos) {
      const start = p.startsAt ? new Date(p.startsAt) : null;
      const end = p.endsAt ? new Date(p.endsAt + 'T23:59:59') : null;
      if (start && now < start) continue;
      if (end && now > end) continue;
      return p;
    }
    return null;
  }

  /** Descuento de combo familiar aplicado (0 si no hay combo). */
  getComboDiscount() {
    if (!this.selectedCombo || !this.selectedCombo.percentDiscount) return 0;
    return this.selectedCombo.percentDiscount;
  }

  calculateTotal() {
    const basePrice = this.selectedContainer ? Number(this.selectedContainer.price) || 0 : 0;
    const toppingsTotal = Object.keys(this.selectedToppings).reduce((sum, topId) => {
      const top = this.findTopping(topId);
      return sum + (top ? Number(top.price) || 0 : 0);
    }, 0);
    // Recargo premium de los gustos elegidos (el servidor lo recomputa igual).
    const all = this.getFlavorsList();
    const surchargeTotal = Object.keys(this.selectedFlavors).reduce((sum, fId) => {
      const f = all.find(x => x.id === fId);
      return sum + (f ? Math.max(0, Number(f.surcharge) || 0) : 0);
    }, 0);

    let subtotal = basePrice + toppingsTotal + surchargeTotal;

    // Descuento de promoción de temporada (sobre subtotal, redondeado a centavos).
    const promo = this.getActiveSeasonalPromo();
    if (promo && promo.percent) {
      subtotal = Math.round(subtotal * (100 - promo.percent) / 100 * 100) / 100;
    }

    // Descuento de combo familiar (sobre subtotal ya con promo).
    const comboDisc = this.getComboDiscount();
    if (comboDisc) {
      subtotal = Math.round(subtotal * (100 - comboDisc) / 100 * 100) / 100;
    }

    return Math.max(0, subtotal);
  }

  initDOM() {
    let existingModal = document.getElementById('iceCreamWizardModal');
    if (existingModal) existingModal.remove();

    const modal = document.createElement('div');
    modal.id = 'iceCreamWizardModal';
    modal.className = 'modal-overlay';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'iceCreamWizardTitle');
    modal.innerHTML = `
      <div class="modal-box ice-cream-wizard-box">
        <header class="icw-header">
          <div>
            <h2 class="icw-title" id="iceCreamWizardTitle">🍧 Armá tu helado</h2>
            <p class="icw-subtitle">Elegí el tamaño, tus sabores y los toppings</p>
          </div>
          <button type="button" class="modal-close icw-close" id="closeIceCreamWizardBtn" aria-label="Cerrar">✕</button>
        </header>

        <div class="icw-body" id="iceCreamWizardBody">
          <section class="icw-section">
            <h3 class="icw-step"><span class="icw-step-num">1</span> Elegí el tamaño</h3>
            <div class="icw-sizes" id="iceCreamSizes"></div>
            <p class="icw-size-pending" id="iceCreamSizeHint">Elegí un tamaño para ver los sabores 👇</p>
          </section>

          <section class="icw-section" id="iceCreamFlavorsSection" hidden>
            <h3 class="icw-step">
              <span class="icw-step-num">2</span> Elegí tus sabores
              <span class="icw-counter" id="iceCreamFlavorCounter">0 / 2</span>
            </h3>
            <div class="icw-chips" id="iceCreamFlavorChips"></div>
            <div class="icw-chips" id="iceCreamDietChips" style="margin-top:6px;"></div>
            <div class="icw-flavors" id="iceCreamFlavors"></div>
            <p class="icw-hint" id="iceCreamFlavorHint"></p>
          </section>

          <section class="icw-section" id="iceCreamToppingsSection" hidden>
            <h3 class="icw-step">
              <span class="icw-step-num">3</span> Sumá toppings y salsas
              <span class="icw-optional">opcional</span>
            </h3>
            <div id="iceCreamToppings"></div>
          </section>

          <section class="icw-section" id="iceCreamPromoSection" hidden>
            <h3 class="icw-step">
              <span class="icw-step-num">4</span> Promoción vigente
            </h3>
            <div id="iceCreamSeasonalPromos"></div>
          </section>

          <section class="icw-section" id="iceCreamComboSection" hidden>
            <h3 class="icw-step">
              <span class="icw-step-num">5</span> Combo familiar
            </h3>
            <div id="iceCreamFamilyCombos"></div>
          </section>
        </div>

        <footer class="icw-footer" id="iceCreamWizardFooter">
          <div class="icw-summary" id="iceCreamSummaryLine" aria-live="polite" aria-atomic="true"></div>
          <div class="icw-footer-row">
            <div class="icw-total" aria-live="polite" aria-atomic="true">
              <span>Total</span>
              <strong id="wizardTotalPriceDisplay">${this.currency} 0</strong>
            </div>
            <button type="button" class="btn-wa-submit icw-add" id="btnConfirmIceCreamOrder">🛒 Agregar</button>
          </div>
        </footer>
      </div>
    `;

    document.body.appendChild(modal);
    this.attachEvents();
    this.render();
  }

  attachEvents() {
    const modal = document.getElementById('iceCreamWizardModal');
    if (!modal) return;

    const closeBtn = document.getElementById('closeIceCreamWizardBtn');
    if (closeBtn) closeBtn.onclick = () => this.close();

    const btnConfirm = document.getElementById('btnConfirmIceCreamOrder');
    if (btnConfirm) btnConfirm.onclick = () => this.confirmAndAddToCart();

    // Cerrar tocando el fondo (no el panel).
    modal.addEventListener('click', (e) => {
      if (e.target === modal) this.close();
    });

    // Delegación de los controles internos (sin re-binding al re-renderizar).
    modal.addEventListener('click', (e) => {
      const target = e.target;
      if (!target || !target.closest) return;

      const sizeBtn = target.closest('[data-icw-size]');
      if (sizeBtn) { this.selectContainer(sizeBtn.getAttribute('data-icw-size')); return; }

      const chip = target.closest('[data-icw-cat]');
      if (chip) { this.setFlavorCategory(chip.getAttribute('data-icw-cat')); return; }

      const diet = target.closest('[data-icw-diet]');
      if (diet) { this.setDietFilter(diet.getAttribute('data-icw-diet')); return; }

      const flavorBtn = target.closest('[data-icw-flavor]');
      if (flavorBtn) { this.toggleFlavor(flavorBtn.getAttribute('data-icw-flavor')); return; }

      const toppingBtn = target.closest('[data-icw-topping]');
      if (toppingBtn) { this.toggleTopping(toppingBtn.getAttribute('data-icw-topping')); return; }

      const comboBtn = target.closest('[data-icw-combo]');
      if (comboBtn) { this.toggleCombo(comboBtn.getAttribute('data-icw-combo')); return; }
    });
  }

  selectContainer(containerId) {
    const found = this.getContainers().find(c => c.id === containerId);
    if (!found) return;
    this.selectedContainer = found;
    this.sizeChosen = true;

    // Si el nuevo tamaño admite menos sabores, recortamos los que sobran.
    const ids = Object.keys(this.selectedFlavors);
    while (ids.length > found.maxFlavors) {
      delete this.selectedFlavors[ids.pop()];
    }

    this.renderSizes();
    this.renderFlavors();
    this.renderSummary();
    this.updateFlowVisibility();

    // Al elegir el tamaño se despliegan los sabores: los acercamos a la vista.
    const flavorsSection = document.getElementById('iceCreamFlavorsSection');
    if (flavorsSection && flavorsSection.hidden === false && typeof flavorsSection.scrollIntoView === 'function') {
      const reduceMotion = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      flavorsSection.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'nearest' });
    }
  }

  setFlavorCategory(category) {
    this.activeFlavorCat = category;
    this.renderFlavorChips();
    this.renderDietChips();
    this.renderFlavors();
  }

  setDietFilter(filter) {
    // Tocar el filtro activo lo apaga (vuelve a "Todos"), como los chips de categoría.
    const next = ['NOTACC', 'VEGAN'].includes(filter) ? filter : 'ALL';
    this.activeDietFilter = (next !== 'ALL' && this.activeDietFilter === next) ? 'ALL' : next;
    this.renderDietChips();
    this.renderFlavors();
  }

  /** Selecciona/deseleciona un combo familiar para el contenedor elegido. */
  toggleCombo(comboId) {
    const combo = this.familyCombos.find(c => c.id === comboId);
    if (!combo) return;
    // Solo aplica si el contenedor del combo coincide con el elegido.
    if (this.selectedContainer && combo.containerId !== this.selectedContainer.id) return;
    this.selectedCombo = (this.selectedCombo && this.selectedCombo.id === comboId) ? null : combo;
    this.renderFamilyCombos();
    this.renderSummary();
  }

  matchesDiet(flavor) {
    if (this.activeDietFilter === 'ALL') return true;
    const tags = Array.isArray(flavor.tags) ? flavor.tags : [];
    if (this.activeDietFilter === 'NOTACC') return tags.includes('celiac') || tags.includes('singluten');
    if (this.activeDietFilter === 'VEGAN') return tags.includes('vegano') || tags.includes('vegan');
    return true;
  }

  toggleFlavor(flavorId) {
    const flavor = this.getFlavorsList().find(f => f.id === flavorId);
    if (!flavor || flavor.outOfStock) return;

    if (this.selectedFlavors[flavorId]) {
      delete this.selectedFlavors[flavorId];
    } else if (this.getTotalSelectedFlavorsCount() < this.selectedContainer.maxFlavors) {
      this.selectedFlavors[flavorId] = 1;
    }

    this.renderFlavors();
    this.renderSummary();
  }

  toggleTopping(toppingId) {
    if (this.selectedToppings[toppingId]) {
      delete this.selectedToppings[toppingId];
    } else {
      this.selectedToppings[toppingId] = 1;
    }

    // Actualización puntual (no re-renderizamos toda la lista para no perder scroll).
    const btn = document.querySelector(`[data-icw-topping="${toppingId}"]`);
    if (btn) {
      const selected = !!this.selectedToppings[toppingId];
      btn.classList.toggle('is-selected', selected);
      btn.setAttribute('aria-pressed', String(selected));
      const check = btn.querySelector('.icw-topping-check');
      if (check) check.textContent = selected ? '✓' : '';
    }
    this.renderSummary();
  }

  render() {
    this.renderSizes();
    this.renderFlavorChips();
    this.renderDietChips();
    this.renderFlavors();
    this.renderToppings();
    this.renderSeasonalPromos();
    this.renderFamilyCombos();
    this.renderSummary();
    this.updateFlowVisibility();
  }

  /**
   * Divulgación progresiva: sabores y toppings sólo se muestran una vez que el
   * comensal eligió el tamaño. Antes aparecían todos los pasos a la vez y la
   * vista quedaba saturada.
   */
  updateFlowVisibility() {
    const show = this.sizeChosen && !!this.selectedContainer;

    const flavorsSection = document.getElementById('iceCreamFlavorsSection');
    if (flavorsSection) flavorsSection.hidden = !show;

    const toppingsSection = document.getElementById('iceCreamToppingsSection');
    if (toppingsSection) toppingsSection.hidden = !show;

    const hint = document.getElementById('iceCreamSizeHint');
    if (hint) hint.hidden = show;
  }

  renderSizes() {
    const el = document.getElementById('iceCreamSizes');
    if (!el) return;

    el.innerHTML = this.getContainers().map(c => {
      const selected = this.selectedContainer && this.selectedContainer.id === c.id;
      const badge = c.badge ? `<span class="icw-size-badge">${escapeHtml(c.badge)}</span>` : '';
      return `
        <button type="button" class="icw-size${selected ? ' is-selected' : ''}"
                data-icw-size="${escapeHtml(c.id)}" aria-pressed="${selected}">
          ${badge}
          <span class="icw-size-icon">${c.icon}</span>
          <span class="icw-size-name">${escapeHtml(c.name)}</span>
          <span class="icw-size-cap">${escapeHtml(c.capacityLabel)}</span>
          <span class="icw-size-price">${this.currency} ${c.price}</span>
        </button>`;
    }).join('');
  }

  renderFlavorChips() {
    const el = document.getElementById('iceCreamFlavorChips');
    if (!el) return;

    const buckets = this.getFlavorBuckets();
    // Con 0 o 1 grupo no hay nada que filtrar: ocultamos los chips.
    if (buckets.length <= 1) {
      el.style.display = 'none';
      el.innerHTML = '';
      return;
    }
    el.style.display = 'flex';

    const all = this.getFlavorsList();
    const countFor = (bucket) => all.filter(f => (f.categoryName || 'Carta de la Casa') === bucket).length;
    const chip = (key, label) => `
      <button type="button" class="cat-pill${this.activeFlavorCat === key ? ' active' : ''}"
              data-icw-cat="${escapeHtml(key)}">${label}</button>`;

    el.innerHTML = chip('ALL', `Todos (${all.length})`)
      + buckets.map(b => chip(b, `${FLAVOR_EMOJI[b] || '🍨'} ${escapeHtml(b)} (${countFor(b)})`)).join('');
  }

  renderDietChips() {
    const el = document.getElementById('iceCreamDietChips');
    if (!el) return;
    const all = this.getFlavorsList();
    const hasTacc = all.some(f => (f.tags || []).some(t => t === 'celiac' || t === 'singluten'));
    const hasVegan = all.some(f => (f.tags || []).some(t => t === 'vegano' || t === 'vegan'));
    // Sin gustos marcados no hay nada que filtrar: fila oculta.
    if (!hasTacc && !hasVegan) {
      el.style.display = 'none';
      el.innerHTML = '';
      if (this.activeDietFilter !== 'ALL') this.activeDietFilter = 'ALL';
      return;
    }
    el.style.display = 'flex';
    const pill = (key, label) => `
      <button type="button" class="cat-pill${this.activeDietFilter === key ? ' active' : ''}"
              data-icw-diet="${key}" aria-pressed="${this.activeDietFilter === key}">${label}</button>`;
    el.innerHTML = pill('ALL', 'Todos')
      + (hasTacc ? pill('NOTACC', '🌾 Sin TACC') : '')
      + (hasVegan ? pill('VEGAN', '🌱 Vegano') : '');
  }

  renderFlavors() {
    const el = document.getElementById('iceCreamFlavors');
    if (!el) return;

    // Sin tamaño elegido no hay límite de sabores ni nada que listar todavía.
    if (!this.selectedContainer) {
      el.innerHTML = '';
      return;
    }

    const all = this.getFlavorsList();
    const list = all
      .filter(f => this.activeFlavorCat === 'ALL' || (f.categoryName || 'Carta de la Casa') === this.activeFlavorCat)
      .filter(f => this.matchesDiet(f));

    if (!list.length) {
      el.innerHTML = '<p class="icw-hint">No hay sabores en esta categoría.</p>';
      return;
    }

    const max = this.selectedContainer.maxFlavors;
    const count = this.getTotalSelectedFlavorsCount();

    el.innerHTML = list.map(f => {
      const selected = !!this.selectedFlavors[f.id];
      const out = Boolean(f.outOfStock);
      const disabled = out || (!selected && count >= max);
      const tags = this.renderFlavorTags(f);
      const surcharge = Math.max(0, Number(f.surcharge) || 0);
      const photo = typeof f.photoUrl === 'string' && /^https?:\/\//i.test(f.photoUrl)
        ? `<img src="${escapeHtml(f.photoUrl)}" alt="" loading="lazy" decoding="async" style="width:34px; height:34px; border-radius:8px; object-fit:cover; flex-shrink:0;" data-js-error-style-display="none">`
        : '';

      return `
        <button type="button" class="icw-flavor${selected ? ' is-selected' : ''}${disabled ? ' is-disabled' : ''}"
                data-icw-flavor="${escapeHtml(f.id)}" aria-pressed="${selected}" ${disabled ? 'disabled' : ''}>
          <span class="icw-flavor-check">${selected ? '✓' : ''}</span>
          ${photo}
          <span class="icw-flavor-info">
            <span class="icw-flavor-name">${escapeHtml(f.name)}${surcharge > 0 ? ` <span class="dish-badge" style="background:rgba(236,201,75,0.2); color:var(--chalk-gold); border:1px solid rgba(236,201,75,0.5);">+$${surcharge}</span>` : ''}</span>
            ${f.description ? `<span class="icw-flavor-desc">${escapeHtml(f.description)}</span>` : ''}
            ${tags ? `<span class="icw-flavor-tags">${tags}</span>` : ''}
          </span>
        </button>`;
    }).join('');
  }

  renderFlavorTags(flavor) {
    const tags = Array.isArray(flavor.tags) ? flavor.tags : [];
    let html = '';
    if (flavor.outOfStock) html += '<span class="dish-badge" style="background:#E53E3E; color:#fff;">✕ Agotado hoy</span>';
    if (tags.includes('star')) html += '<span class="dish-badge badge-star">⭐ Favorito</span>';
    if (tags.includes('celiac') || tags.includes('singluten')) html += '<span class="dish-badge badge-celiac">🌾 Sin TACC</span>';
    if (tags.includes('vegano') || tags.includes('vegan') || tags.includes('veggie')) html += '<span class="dish-badge badge-veggie">🌱 Vegano</span>';
    return html;
  }

  renderToppings() {
    const el = document.getElementById('iceCreamToppings');
    if (!el) return;

    const groups = this.getToppingGroups();

    el.innerHTML = groups.filter(g => g.items.length).map(g => `
      <div class="icw-toppings-group">
        <h4>${g.title}</h4>
        <div class="icw-toppings">
          ${g.items.map(t => this.renderToppingCard(t)).join('')}
        </div>
      </div>`).join('');
  }

  renderToppingCard(topping) {
    const selected = !!this.selectedToppings[topping.id];
    return `
      <button type="button" class="icw-topping${selected ? ' is-selected' : ''}"
              data-icw-topping="${escapeHtml(topping.id)}" aria-pressed="${selected}">
        <span class="icw-topping-main">
          <span class="icw-topping-ico">${topping.icon}</span>
          <span class="icw-topping-text">
            <span class="icw-topping-name">${escapeHtml(topping.name)}</span>
            <span class="icw-topping-price">+${this.currency} ${topping.price}</span>
          </span>
        </span>
        <span class="icw-topping-check">${selected ? '✓' : ''}</span>
      </button>`;
  }

  /** Render promociones de temporada activas (solo si hay contenedor elegido). */
  renderSeasonalPromos() {
    const el = document.getElementById('iceCreamSeasonalPromos');
    if (!el) return;
    if (!this.selectedContainer) {
      el.innerHTML = '';
      el.hidden = true;
      return;
    }
    const promo = this.getActiveSeasonalPromo();
    if (!promo) {
      el.innerHTML = '';
      el.hidden = true;
      return;
    }
    el.hidden = false;
    el.innerHTML = `
      <div class="icw-promo">
        <span class="icw-promo-badge">🏷️ ${escapeHtml(promo.name)}</span>
        <span class="icw-promo-desc">${promo.percent}% de descuento en tu helado</span>
      </div>`;
  }

  /** Render combos familiares disponibles para el contenedor elegido. */
  renderFamilyCombos() {
    const el = document.getElementById('iceCreamFamilyCombos');
    if (!el) return;
    if (!this.selectedContainer) {
      el.innerHTML = '';
      el.hidden = true;
      return;
    }
    const combos = this.familyCombos.filter(c => c.containerId === this.selectedContainer.id);
    if (!combos.length) {
      el.innerHTML = '';
      el.hidden = true;
      return;
    }
    el.hidden = false;
    el.innerHTML = combos.map(c => {
      const selected = this.selectedCombo && this.selectedCombo.id === c.id;
      const disc = c.percentDiscount ? ` -${c.percentDiscount}%` : '';
      return `
        <button type="button" class="icw-combo${selected ? ' is-selected' : ''}"
                data-icw-combo="${escapeHtml(c.id)}" aria-pressed="${selected}">
          <span class="icw-combo-badge">${c.badge}</span>
          <span class="icw-combo-name">${escapeHtml(c.name)}</span>
          <span class="icw-combo-desc">${escapeHtml(c.desc)}${disc}</span>
        </button>`;
    }).join('');
  }

  renderSummary() {
    const count = this.getTotalSelectedFlavorsCount();
    const max = this.selectedContainer ? this.selectedContainer.maxFlavors : 0;
    const total = this.calculateTotal();

    const counter = document.getElementById('iceCreamFlavorCounter');
    if (counter) counter.textContent = `${count} / ${max}`;

    const totalEl = document.getElementById('wizardTotalPriceDisplay');
    if (totalEl) totalEl.textContent = `${this.currency} ${total}`;

    const line = document.getElementById('iceCreamSummaryLine');
    if (line) {
      if (!this.selectedContainer) {
        line.textContent = 'Elegí un tamaño para empezar';
      } else {
        const parts = [this.selectedContainer.name];
        parts.push(count === 1 ? '1 sabor' : `${count} sabores`);
        const toppings = Object.keys(this.selectedToppings).length;
        if (toppings) parts.push(toppings === 1 ? '1 agregado' : `${toppings} agregados`);
        const promo = this.getActiveSeasonalPromo();
        if (promo) parts.push(`🏷️ ${promo.percent}% OFF`);
        if (this.selectedCombo) parts.push(`🎁 ${this.selectedCombo.badge}`);
        line.textContent = parts.join(' · ');
      }
    }

    const hint = document.getElementById('iceCreamFlavorHint');
    if (hint) {
      if (!this.selectedContainer) hint.textContent = '';
      else if (count === 0) hint.textContent = `Elegí entre 1 y ${max} sabores`;
      else if (count >= max) hint.textContent = '✓ Límite de sabores alcanzado';
      else hint.textContent = `Podés sumar ${max - count} sabor${max - count === 1 ? '' : 'es'} más`;
    }

    const btn = document.getElementById('btnConfirmIceCreamOrder');
    if (btn) {
      if (!this.selectedContainer) {
        btn.disabled = true;
        btn.textContent = 'Elegí un tamaño';
      } else {
        const ready = count > 0;
        btn.disabled = !ready;
        const discountText = (promo || this.selectedCombo) ? ' con descuento' : '';
        btn.textContent = ready ? `🛒 Agregar · ${this.currency} ${total}${discountText}` : 'Elegí al menos 1 sabor';
      }
    }
  }

  confirmAndAddToCart() {
    if (!this.selectedContainer || this.getTotalSelectedFlavorsCount() === 0) return;

    const allFlavors = this.getFlavorsList();
    const flavorsListDesc = Object.keys(this.selectedFlavors).map(fId => {
      const flavor = allFlavors.find(f => f.id === fId);
      return flavor ? flavor.name : fId;
    }).join(' + ');

    const toppingsDesc = Object.keys(this.selectedToppings).map(tId => {
      const topping = this.findTopping(tId);
      return topping ? topping.name : '';
    }).filter(Boolean).join(' + ');

    const promo = this.getActiveSeasonalPromo();
    const customIceCreamDish = {
      id: `icecream_${Date.now()}`,
      categoryId: 'heladeria_custom',
      name: `${this.selectedContainer.name} a medida`,
      price: this.calculateTotal(),
      description: `Sabores: [${flavorsListDesc}]${toppingsDesc ? ` • Toppings: [${toppingsDesc}]` : ''}`,
      tags: ['star'],
      photoUrl: null,
      isCustomIceCream: true,
      customOptions: {
        container: this.selectedContainer,
        flavors: this.selectedFlavors,
        toppings: this.selectedToppings,
        ...(this.selectedCombo ? { combo: this.selectedCombo } : {}),
        ...(promo ? { seasonalPromo: { id: promo.id, name: promo.name, percent: promo.percent } } : {})
      }
    };

    this.onAddToCart(customIceCreamDish);
    this.close();
  }

  open() {
    // Cada apertura arranca un armado limpio: primero tamaño, después sabores.
    this.selectedContainer = null;
    this.sizeChosen = false;
    this.selectedFlavors = {};
    this.selectedToppings = {};
    this.activeFlavorCat = 'ALL';
    this.activeDietFilter = 'ALL';

    this.render();
    const modal = document.getElementById('iceCreamWizardModal');
    if (modal) modal.classList.add('active');
    // Exponer la instancia por compatibilidad (algunos estilos/atajos la referencian).
    window.activeIceCreamWizard = this;
  }

  close() {
    const modal = document.getElementById('iceCreamWizardModal');
    if (modal) modal.classList.remove('active');
  }
}
