import { escapeHtml } from '/js/utils/escapeHtmlBrowser.js';
import {
  openSmartReviewModal as openSmartReviewModalMod,
  closeSmartReviewModal as closeSmartReviewModalMod,
  handleStarSelect as handleStarSelectMod,
  showPrivateFeedbackBox as showPrivateFeedbackBoxMod,
  showGoogleReviewBox as showGoogleReviewBoxMod,
  handleGoogleReviewClick as handleGoogleReviewClickMod,
  submitPrivateFeedback as submitPrivateFeedbackMod,
  initStarHover as initStarHoverMod,
} from './menu/smartReviews.js';
import {
  isMozoVirtualEnabled as isMozoVirtualEnabledMod,
  handleMozoVirtualToggle as handleMozoVirtualToggleMod,
} from './menu/virtualWaiterHeuristics.js';
import { handleOrderPaymentChange as handleOrderPaymentChangeMod } from './menu/orderCheckout.js';
import {
  openWifiModal as openWifiModalMod,
  closeWifiModal as closeWifiModalMod,
  copyWifiPassword as copyWifiPasswordMod,
  stopCategoryTTS as stopCategoryTTSMod,
  pauseCategoryTTS as pauseCategoryTTSMod,
  resumeCategoryTTS as resumeCategoryTTSMod,
  readSelectedCategoryTTS as readSelectedCategoryTTSMod,
  initPushPrompt as initPushPromptMod,
  requestPushPermission as requestPushPermissionMod,
  dismissPushPrompt as dismissPushPromptMod,
  openRestaurantInfoModal as openRestaurantInfoModalMod,
  closeRestaurantInfoModal as closeRestaurantInfoModalMod,
  shareRestaurantUrl as shareRestaurantUrlMod,
  initGlobalModalDismiss as initGlobalModalDismissMod,
} from './menu/menuModals.js';
import {
  resolveEventTheme,
  parseGuestContext,
  openReservationModal as openReservationModalMod,
  closeReservationModal as closeReservationModalMod,
  submitReservation as submitReservationMod,
} from './menu/eventGuestMode.js';
import { computeTipAmount as computeTipAmountMod } from './menu/tipCalculator.js';
import { renderWeddingItineraryHTML as renderWeddingItineraryHTMLMod } from './menu/weddingItinerary.js';
import {
  isFreePrice as isFreePriceMod,
  getDishNoteCopy as getDishNoteCopyMod,
  resolveNeonAccent as resolveNeonAccentMod,
  normalizeNeonHex as normalizeNeonHexMod,
  neonHexToRgb as neonHexToRgbMod,
  resolveIceCreamButtonStyle as resolveIceCreamButtonStyleMod,
} from './menu/menuPresentation.js';
import {
  isRestaurantOpenNow as isRestaurantOpenNowMod,
  computeOpenStatus as computeOpenStatusMod,
} from './menu/openStatus.js';
import {
  saveOrderTracking as saveOrderTrackingMod,
  showOrderTrackingFab as showOrderTrackingFabMod,
  initOrderTracking as initOrderTrackingMod,
  openOrderTracking as openOrderTrackingMod,
  closeOrderTracking as closeOrderTrackingMod,
  refreshOrderTracking as refreshOrderTrackingMod,
  openReviewNudge as openReviewNudgeMod,
  selectTrackedOrder as selectTrackedOrderMod,
  forgetOrderTracking as forgetOrderTrackingMod,
  reopenOrderWhatsApp as reopenOrderWhatsAppMod,
  scheduleBillNudge as scheduleBillNudgeMod,
  maybeOpenDishDeepLink as maybeOpenDishDeepLinkMod,
  maybeOpenReviewFromLink as maybeOpenReviewFromLinkMod,
  flashDishCard as flashDishCardMod,
  resolvePrepEstimateForMode as resolvePrepEstimateForModeMod,
} from './menu/orderTracking.js';
import {
  maybeAutoEnterStories as maybeAutoEnterStoriesMod,
  toggleStoriesMode as toggleStoriesModeMod,
} from './menu/storiesLayout.js';
import {
  buildReorderPlan as buildReorderPlanMod,
  describeReorderPlan as describeReorderPlanMod,
  getReorderForSlug as getReorderForSlugMod,
  saveReorderForSlug as saveReorderForSlugMod,
} from './menu/reorder.js';
import { LAYOUT_IDS, CLASSIC_THEME_IDS, HELADERIA_THEME_IDS, PERFUMERY_THEME_IDS, THEME_PAIRINGS } from './menu/themeManifest.js';
import { initModalA11y } from './modalA11y.js';
import { applyViralFooter } from './utils/viralFooter.js';
import {
  analyzeCartContextForUpsell as analyzeCartContextForUpsellMod,
  getUpsellCandidates as getUpsellCandidatesMod,
  renderUpsellSuggestions as renderUpsellSuggestionsMod,
  quickAddUpsellItem as quickAddUpsellItemMod,
  detectCrossSellOpportunity as detectCrossSellOpportunityMod,
  renderCrossSellSection as renderCrossSellSectionMod
} from './menu/cartUpsell.js';
import { buildMenuSnapshot } from './menu/menuState.js';
import { submitWhatsAppOrder as submitWhatsAppOrderMod } from './menu/orderSubmit.js';
import { renderHeader as renderHeaderMod } from './menu/menuHeader.js';
import {
  getDishScheduleStatus as getDishScheduleStatusMod,
  renderChefSpecials as renderChefSpecialsMod,
  renderDishes as renderDishesMod,
  renderSingleDishCard as renderSingleDishCardMod,
  renderGuestInvite as renderGuestInviteMod,
  renderWeddingItinerary as renderWeddingItineraryMod
} from './menu/menuRender.js';

// State
let restaurantData = null;
let selectedCategory = 'ALL';
let cart = {}; // { dishId: { dish, qty } }
let pendingDishNoteAction = null;
let deliveryFee = 0;
let appliedCoupon = null; // { code: 'PROMO10', type: 'percent', value: 10 }
let discountAmount = 0;
let tipPercent = 0;   // propina sugerida seleccionada (0 = sin propina)
let tipCustom = null; // monto de propina fijo (tiene prioridad)
let weddingItineraryTimer = null; // re-render del timeline en vivo cada 30s

// Puente window ↔ estado del módulo: menu-modules.js y componentes (wizards, GroupCartManager)
// leen/escriben window.restaurantData y window.cart, pero el estado real vive en este módulo.
// Sin este puente recibían undefined/{} y los canales Realtime caían al slug 'default'.
Object.defineProperties(window, {
  restaurantData: { get: () => restaurantData, configurable: true },
  cart: {
    get: () => cart,
    set: (value) => { cart = value; },
    configurable: true
  }
});

    // XSS Sanitizer Helper
    

    // Waiter Call & Analytics Tracking
    function openWaiterModal() {
      updateTableServiceUI();
      document.getElementById('waiterModal').classList.add('active');
    }
    function closeWaiterModal() {
      document.getElementById('waiterModal').classList.remove('active');
    }
    // Servicio de mesa configurable: el dueño decide qué ofrece (flags
    // allowWaiterCall/allowBillRequest, defaults encendidos). "Pedir la
    // cuenta" además solo tiene sentido comiendo en el local: en DELIVERY o
    // TAKEAWAY no hay mesa que cerrar y los botones se ocultan.
    function isTableBillVisible() {
      if (!restaurantData) return true; // antes de cargar: no ocultar nada
      if (restaurantData.allowBillRequest === false) return false;
      const modeEl = document.getElementById('orderMode');
      const mode = modeEl ? modeEl.value : 'LOCAL';
      return mode === 'LOCAL';
    }
    // Carta vitrina vs con pedidos: el dueño decide si el menú lleva carrito
    // (default encendido). Sin pedidos no hay "+" en platos, ni barra, ni
    // grupo, ni checkout: la carta solo muestra.
    function areMenuOrdersEnabled() {
      return !restaurantData || restaurantData.allowMenuOrders !== false;
    }
    // Barra de filtros configurable (fija / auto-oculta / compacta): el dueño
    // elige en Studio → Estética (`restaurant.filterBarMode`, default fija).
    // `?filterbar=<modo>` previsualiza por link (espejo de ?theme=/?morph=).
    // Auto-oculta: al bajar más de 220px la barra colapsa (más carta visible);
    // al subir o volver arriba reaparece. Compacta: todo más chico (ver CSS).
    const FILTER_BAR_MODES = ['fixed', 'autohide', 'compact'];
    let filterBarScrollBound = false;
    let filterLastY = 0;
    let filterTicking = false;
    function resolveFilterBarMode() {
      const preview = new URLSearchParams(window.location.search).get('filterbar');
      if (preview && FILTER_BAR_MODES.includes(preview)) return preview;
      const saved = restaurantData && restaurantData.filterBarMode;
      return FILTER_BAR_MODES.includes(saved) ? saved : 'fixed';
    }
    function applyFilterBarMode() {
      const mode = resolveFilterBarMode();
      document.body.classList.toggle('filter-autohide', mode === 'autohide');
      document.body.classList.toggle('filter-compact', mode === 'compact');
      document.body.classList.remove('filter-hidden');
      filterLastY = window.scrollY || 0;
      if (mode === 'autohide' && !filterBarScrollBound) {
        filterBarScrollBound = true;
        window.addEventListener('scroll', () => {
          if (filterTicking) return;
          filterTicking = true;
          requestAnimationFrame(() => {
            filterTicking = false;
            updateFilterAutohide();
          });
        }, { passive: true });
      }
    }
    function updateFilterAutohide() {
      if (!document.body.classList.contains('filter-autohide')) return;
      const y = window.scrollY || 0;
      const goingDown = y > filterLastY + 4;
      const goingUp = y < filterLastY - 4;
      filterLastY = y;
      // Si el foco quedó dentro de la barra al ocultarla, se suelta (a11y).
      const hide = y > 220 && goingDown;
      const show = y <= 220 || goingUp;
      if (hide && !document.body.classList.contains('filter-hidden')) {
        const active = document.activeElement;
        if (active && active.closest && active.closest('.filter-collapse')) active.blur();
        document.body.classList.add('filter-hidden');
      } else if (show) {
        document.body.classList.remove('filter-hidden');
      }
    }
    function updateTableServiceUI() {
      const allowWaiter = !restaurantData || restaurantData.allowWaiterCall !== false;
      const showBill = isTableBillVisible();
      const fab = document.getElementById('waiterFab');
      if (fab) fab.style.display = (!allowWaiter && !showBill) ? 'none' : '';
      const btnMozo = document.getElementById('btnCallWaiter');
      if (btnMozo) btnMozo.style.display = allowWaiter ? '' : 'none';
      const btnCash = document.getElementById('btnBillCash');
      if (btnCash) btnCash.style.display = showBill ? '' : 'none';
      const btnCard = document.getElementById('btnBillCard');
      if (btnCard) btnCard.style.display = showBill ? '' : 'none';
      updateFabVisibility();
    }
    // Los FAB flotantes (mozo / seguimiento) no deben quedar encima de la barra
    // de controles cuando ésta cae cerca del borde inferior de la pantalla al
    // abrir el menú (tapa moneda, categorías o buscador). Mientras se superponen
    // se ocultan; al scrollear y dejar la barra arriba, reaparecen.
    let fabVisibilityTicking = false;
    let fabVisibilityBound = false;
    function isElementShown(el) {
      return Boolean(el) && el.style.display !== 'none';
    }
    function updateFabVisibility() {
      const wrapper = document.querySelector('.controls-wrapper');
      if (!wrapper) return;
      const fab = document.getElementById('waiterFab');
      const trackingFab = document.getElementById('orderTrackingFab');
      const reorderFab = document.getElementById('reorderFab');
      // #5 "Pedir de nuevo": se apila sobre el de seguimiento, o toma su
      // lugar si no hay pedido en seguimiento (misma columna, sin huecos).
      const trackingShown = isElementShown(trackingFab);
      if (reorderFab) {
        reorderFab.style.bottom = trackingShown ? '212px' : '146px';
      }
      // Zona de colisión = la columna visible completa (del FAB más bajo al
      // más alto): la barra sticky no debe tapar NINGUNO.
      const shownOffsets = [];
      if (isElementShown(fab)) shownOffsets.push(80);
      if (trackingShown) shownOffsets.push(146);
      if (isElementShown(reorderFab)) shownOffsets.push(trackingShown ? 212 : 146);
      if (!shownOffsets.length) {
        document.body.classList.remove('fab-blocked');
        return;
      }
      // Página sin scroll: no hay forma de correr la barra, dejamos los FAB.
      const canScroll = document.documentElement.scrollHeight > window.innerHeight + 8;
      if (!canScroll) {
        document.body.classList.remove('fab-blocked');
        return;
      }
      const fabBottom = window.innerHeight - Math.min(...shownOffsets);
      const fabTop = window.innerHeight - Math.max(...shownOffsets) - 56;
      const wr = wrapper.getBoundingClientRect();
      const vertical = wr.top < fabBottom + 8 && wr.bottom > fabTop - 8;
      const horizontal = wr.right > window.innerWidth - 88;
      document.body.classList.toggle('fab-blocked', vertical && horizontal);
    }
    function bindFabVisibility() {
      if (fabVisibilityBound) return;
      fabVisibilityBound = true;
      // Cerrar el probador de temas al hacer click afuera, con Escape, o al
      // scrollear/redimensionar (el panel es fixed: si no, quedaría flotando
      // lejos de su disparador).
      const closeDemoThemeBar = () => {
        const panel = document.getElementById('demoThemePanel');
        const fab = document.getElementById('demoThemeFab');
        if (!panel || panel.style.display === 'none') return;
        panel.style.display = 'none';
        if (fab) fab.setAttribute('aria-expanded', 'false');
      };
      window.addEventListener('scroll', () => {
        closeDemoThemeBar();
        if (fabVisibilityTicking) return;
        fabVisibilityTicking = true;
        requestAnimationFrame(() => {
          fabVisibilityTicking = false;
          updateFabVisibility();
        });
      }, { passive: true });
      window.addEventListener('resize', () => {
        closeDemoThemeBar();
        updateFabVisibility();
      });
      window.addEventListener('load', updateFabVisibility);
      const wrapper = document.querySelector('.controls-wrapper');
      if (wrapper && typeof ResizeObserver === 'function') {
        const ro = new ResizeObserver(updateFabVisibility);
        ro.observe(wrapper);
        const header = document.querySelector('.menu-header');
        if (header) ro.observe(header);
      }
      document.addEventListener('click', (e) => {
        const panel = document.getElementById('demoThemePanel');
        const fab = document.getElementById('demoThemeFab');
        if (!panel || panel.style.display === 'none') return;
        if ((fab && fab.contains(e.target)) || panel.contains(e.target)) return;
        closeDemoThemeBar();
      });
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') closeDemoThemeBar();
      });
    }
    // Probador de temas en vivo (SOLO demos /m/demo-*): vitrina de prueba,
    // nada se guarda. Respeta el mismo lockdown que ?theme= (heladería solo
    // sus 12 temas). Nombres cortos = los del selector del Studio.
    const THEME_SHORT_NAMES = {
      classic: 'Pizarrón Clásico', emerald: 'Esmeralda Bistro', rustic: 'Café Rústico',
      taqueria: 'Taquería Fiesta', bar: 'Bar Nocturno', moderna: 'Cafetería Moderna',
      foodtruck: 'Food Truck', gamer: 'Gamer & Arcade', otaku: 'Otaku & Anime',
      explosivo: 'Explosivo', infantil: 'Infantil', alegre: 'Alegre',
      basketball: 'Basketball', football: 'Football', 'smash-urban': 'Smash Urban',
      'glass-gastro': 'Glass Gastro', ticket: 'Ticket Térmico',
      'helado-fiesta': 'Fiesta de Helado', 'helado-crema': 'Gelato Crema',
      'helado-menta': 'Menta Granizada', 'helado-tropical': 'Sorbete Tropical',
      'helado-fresa': 'Fresa & Crema', 'helado-cielo': 'Cielo Helado',
      'helado-pastel': 'Sorbete Pastel', gelateria: 'Gelateria',
      'helado-pistacho': 'Pistacchio', 'helado-dulce': 'Dulce de Leche',
      cioccolato: 'Cioccolato', 'helado-mora': 'Mora Noche',
      'helado-cono-waffle': 'Cono Waffle',
      'helado-neon-sunset': 'Neón Sunset',
      'helado-fruta-viva': 'Fruta Viva',
      'helado-retro-50s': 'Retro Años 50',
      nordico: 'Bistró Nordico',
      fuego: 'Pizza al Fuego', burger: 'Burger & Brasa', veggie: 'Huerta Fresca',
      'perfu-farmacia': 'Botica Dermato', 'perfu-noir': 'Parfum Noir'
    };
    // Listas SOLO del espejo del manifest (zero drift): una paleta nueva en
    // api/utils/themeManifest.js aparece sola en el panel de la demo.
    function demoAllowedThemes() {
      if (!restaurantData) return [];
      const bizType = String(restaurantData.businessType || 'restaurant').toLowerCase();
      if (bizType === 'heladeria') return HELADERIA_THEME_IDS;
      if (bizType === 'perfumery') return PERFUMERY_THEME_IDS;
      return CLASSIC_THEME_IDS;
    }
    // Probador de temas del panel (nuevo): nombres cortos de morfología
    // (ids SIEMPRE del espejo del manifest — cero drift) + los 6 presets
    // de neón con su hex (el hex vive en el CSS del tema; acá es display).
    const DEMO_LAYOUT_NAMES = {
      classic: 'Clásica', bento: 'Bento', minimalist: 'Minimalista', neon: 'Neon Nightbar',
      billboard: 'Billboard', ticker: 'Ticker', sticker: 'Sticker', delivery: 'Delivery',
      stories: 'Stories', brutalist: 'Brutalista'
    };
    const DEMO_NEON_PRESETS = [
      { key: 'mint', hex: '#00F5D4' }, { key: 'cyan', hex: '#38BDF8' },
      { key: 'magenta', hex: '#FF3EA5' }, { key: 'amber', hex: '#FBBF24' },
      { key: 'lime', hex: '#A3E635' }, { key: 'violet', hex: '#A78BFA' }
    ];
    function renderDemoThemeBar() {
      const fab = document.getElementById('demoThemeFab');
      const panel = document.getElementById('demoThemePanel');
      if (!panel) return;
      if (!restaurantData || restaurantData.isDemo !== true) {
        if (fab) fab.style.display = 'none';
        panel.style.display = 'none';
        return;
      }
      // El disparador lo renderiza la barra de controles (I18nCurrencyManager):
      // puede no existir todavía en el primer render, pero el panel sí.
      if (fab) {
        fab.style.display = '';
        fab.setAttribute('aria-expanded', panel.style.display === 'none' ? 'false' : 'true');
      }
      const pills = document.getElementById('demoThemePills');
      if (!pills) return;
      const current = document.body.className.match(/theme-([a-z0-9-]+)/);
      const currentTheme = current ? current[1] : (restaurantData.theme || 'emerald');
      // Morfología efectiva actual (param ?morph= o la del local): el pairing
      // rige en AMBOS sentidos — un tema cuya pareja no incluye esta
      // morfología se ofrece deshabilitado (no es una opción real acá).
      let currentMorph = new URLSearchParams(window.location.search).get('morph');
      if (!currentMorph || !LAYOUT_IDS.includes(currentMorph)) currentMorph = restaurantData.layout || 'classic';
      pills.textContent = '';
      for (const t of demoAllowedThemes()) {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = THEME_SHORT_NAMES[t] || t;
        b.setAttribute('aria-pressed', t === currentTheme ? 'true' : 'false');
        b.setAttribute('aria-label', 'Probar tema ' + (THEME_SHORT_NAMES[t] || t));
        // Estados (hover/focus/activo) en la clase .demo-theme-pill del CSS
        // del panel: superficie fija tema-agnóstica, nunca crema-sobre-crema.
        b.className = 'demo-theme-pill';
        const themePairing = THEME_PAIRINGS[t];
        if (themePairing && !themePairing.layouts.includes(currentMorph)) {
          b.disabled = true;
          b.title = 'No encaja con esta morfología';
          b.setAttribute('aria-label', (THEME_SHORT_NAMES[t] || t) + ': no compatible con la morfología actual');
        } else {
          b.setAttribute('data-js-click', 'setDemoTheme|' + t);
        }
        pills.appendChild(b);
      }
      // Morfologías: el ?morph= es el mismo preview del dueño — la demo
      // solo dispara el param en la URL y renderHeader() aplica.
      // PAIRING tema↔morfología: las píldoras que el tema actual no soporta
      // (los temas con firma propia solo viven en Clásica) se deshabilitan —
      // elegir un tema nunca deja un combo roto en pantalla.
      const morphs = document.getElementById('demoMorphPills');
      if (morphs) {
        morphs.textContent = '';
        const pairing = THEME_PAIRINGS[currentTheme];
        for (const m of LAYOUT_IDS) {
          const b = document.createElement('button');
          b.type = 'button';
          b.textContent = DEMO_LAYOUT_NAMES[m] || m;
          b.className = 'demo-theme-pill';
          b.setAttribute('aria-pressed', m === currentMorph ? 'true' : 'false');
          b.setAttribute('aria-label', 'Probar estilo de carta ' + (DEMO_LAYOUT_NAMES[m] || m));
          if (pairing && !pairing.layouts.includes(m)) {
            b.disabled = true;
            b.title = 'Este tema se diseñó para la carta clásica';
            b.setAttribute('aria-label', (DEMO_LAYOUT_NAMES[m] || m) + ': no compatible con este tema (se diseñó para la clásica)');
          } else {
            b.setAttribute('data-js-click', 'setDemoMorph|' + m);
          }
          morphs.appendChild(b);
        }
      }
      // Neón del Nightbar: 6 presets (pisia ?morph=neon + ?neon=key) y el
      // HEX libre (mismos params; el normalizeNeonHex ya filtra lo invalido).
      const swatches = document.getElementById('demoNeonSwatches');
      if (swatches) {
        swatches.textContent = '';
        const params = new URLSearchParams(window.location.search);
        const activeMain = (params.get('morph') || restaurantData.layout) === 'neon';
        const activeHex = (normalizeNeonHexMod(params.get('neon')) || '').toUpperCase();
        const inNeonLayout = document.body.classList.contains('layout-neon');
        for (const p of DEMO_NEON_PRESETS) {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'demo-neon-swatch';
          b.style.background = p.hex;
          b.setAttribute('aria-pressed', (inNeonLayout && activeMain && !activeHex && registryAccent(params.get('neon') || restaurantData.neonAccent) === p.key) ? 'true' : 'false');
          b.title = 'Neón ' + p.key;
          b.setAttribute('aria-label', 'Neón ' + p.key);
          b.setAttribute('data-js-click', 'setDemoNeon|' + p.key);
          swatches.appendChild(b);
        }
      }
    }
    function registryAccent(val) {
      // Acepta la clave elegida; vacío resuelve lo guardado del local (demo → mint).
      return resolveNeonAccentMod(String(val || restaurantData.neonAccent || 'mint'));
    }
    function applyDemoPreviewParam(param) {
      try {
        const url = new URL(window.location.href);
        param(url.searchParams);
        window.history.replaceState({}, '', url.toString());
      } catch (e) {}
      renderHeader();
      renderDishes();
      renderDemoThemeBar();
    }
    function setDemoMorph(morph) {
      if (!restaurantData || restaurantData.isDemo !== true) return;
      const m = String(morph || '');
      if (!LAYOUT_IDS.includes(m)) return; // lockdown: ids del manifest espejo
      // Pairing: una píldora deshabilitada no debería disparar nada, pero el
      // guard vive acá también (invocación por consola incluida).
      const pairing = THEME_PAIRINGS[String(restaurantData.theme || '')];
      if (pairing && !pairing.layouts.includes(m)) return;
      applyDemoPreviewParam((q) => q.set('morph', m));
    }
    function setDemoNeon(key) {
      if (!restaurantData || restaurantData.isDemo !== true) return;
      const k = registryAccent(String(key || ''));
      if (!k) return;
      const hex = (DEMO_NEON_PRESETS.find((p) => p.key === k) || {}).hex;
      // Preset param + el cuadro de colores sigue al preset (el preset manda).
      const picker = document.getElementById('demoNeonHexPicker');
      if (picker) picker.value = (hex || '#00F5D4').toLowerCase();
      applyDemoPreviewParam((q) => { q.set('morph', 'neon'); q.set('neon', k); });
    }
    function setDemoNeonHex(raw) {
      if (!restaurantData || restaurantData.isDemo !== true) return;
      const hex = normalizeNeonHexMod(raw);
      const picker = document.getElementById('demoNeonHexPicker');
      if (hex) {
        if (picker) picker.value = hex.toLowerCase();
        // Hex vuelve a manda encima del preset (menuHeader pisa --neon inline).
        applyDemoPreviewParam((q) => { q.set('morph', 'neon'); q.set('neon', hex); });
      }
    }
    function toggleDemoThemeBar() {
      const fab = document.getElementById('demoThemeFab');
      const panel = document.getElementById('demoThemePanel');
      if (!panel || !fab) return;
      const open = panel.style.display !== 'none';
      if (open) {
        panel.style.display = 'none';
      } else {
        panel.style.display = 'block';
        // El panel cuelga del <body> con position:fixed (ningún stacking
        // context del tema lo tapa) y se ubica junto al disparador.
        const rect = fab.getBoundingClientRect();
        const margin = 8;
        const width = panel.offsetWidth;
        const height = panel.offsetHeight;
        const spaceBelow = window.innerHeight - rect.bottom - margin;
        const openUp = height > spaceBelow && rect.top - margin > spaceBelow;
        let left = rect.left;
        if (left + width > window.innerWidth - margin) left = window.innerWidth - width - margin;
        if (left < margin) left = margin;
        let top = openUp ? rect.top - height - margin : rect.bottom + margin;
        if (top < margin) top = margin;
        if (top + height > window.innerHeight - margin) top = Math.max(margin, window.innerHeight - height - margin);
        panel.style.left = left + 'px';
        panel.style.top = top + 'px';
      }
      fab.setAttribute('aria-expanded', open ? 'false' : 'true');
    }
    function setDemoTheme(theme) {
      if (!restaurantData || restaurantData.isDemo !== true) return;
      const t = String(theme || '');
      const allowed = demoAllowedThemes();
      if (!allowed.includes(t)) return; // lockdown: misma allowlist que ?theme=
      restaurantData.theme = t;
      try {
        const url = new URL(window.location.href);
        url.searchParams.set('theme', t);
        // Pairing: si la morfología activa no le queda al tema nuevo (su
        // firma solo vive en classic), el combo se resuelve a su pareja —
        // el probador nunca muestra un tema roto fuera de su morfología.
        const pairing = THEME_PAIRINGS[t];
        if (pairing) {
          const curMorph = url.searchParams.get('morph');
          const effectiveMorph = (curMorph && LAYOUT_IDS.includes(curMorph)) ? curMorph : (restaurantData.layout || 'classic');
          if (!pairing.layouts.includes(effectiveMorph)) url.searchParams.set('morph', pairing.preferred);
        }
        window.history.replaceState({}, '', url.toString());
      } catch (e) {}
      renderHeader();
      renderDishes();
      renderDemoThemeBar();
    }
    function sendWaiterCall(type) {
      // Defensa en el cliente (el server responde 403 igual): un botón oculto
      // no debería disparar nada aunque se invoque por consola.
      if (type === 'mozo') {
        if (restaurantData && restaurantData.allowWaiterCall === false) return;
      } else if (!isTableBillVisible()) {
        return;
      }
      const mesa = document.getElementById('waiterTableNum').value.trim() || 'No especificada';
      // Track analytics (fire-and-forget, canal unificado; una sola vez por click).
      trackPublicEvent('waiter');
      // Clave de idempotencia por click: el doble-tap no duplica el evento en
      // el inbox ni el push (el server la cachea 60s + dedupe 10s por payload).
      const waiterKey = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : `w_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      // Aviso push+inbox al dueño (fire-and-forget: si el push está apagado,
      // igual queda en el inbox; no depende del WhatsApp del local).
      fetch('/api/notifications/waiter-alert', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Idempotency-Key': waiterKey },
        body: JSON.stringify({ slug: getSlug(), table: mesa, type })
      }).catch(() => {});
      if (!restaurantData || !restaurantData.phone) {
        alert('Aviso registrado en el local. Configurá el WhatsApp del restaurante para avisos directos.');
        closeWaiterModal();
        return;
      }
      let msg = '';
      if (type === 'mozo') {
        msg = `🔔 *LLAMADO AL MOZO*%0A📍 Mesa: ${mesa}%0A🕐 ${new Date().toLocaleTimeString()}%0A%0A_Enviado desde el menú digital ScanGo_`;
      } else if (type === 'cuenta_efectivo') {
        msg = `🧾 *CUENTA SOLICITADA*%0A📍 Mesa: ${mesa}%0A💵 Forma de pago: *Efectivo*%0A🕐 ${new Date().toLocaleTimeString()}%0A%0A_Enviado desde el menú digital ScanGo_`;
      } else if (type === 'cuenta_tarjeta') {
        msg = `🧾 *CUENTA SOLICITADA*%0A📍 Mesa: ${mesa}%0A💳 Forma de pago: *Tarjeta*%0A🕐 ${new Date().toLocaleTimeString()}%0A%0A_Enviado desde el menú digital ScanGo_`;
      }
      window.open(`https://wa.me/${restaurantData.phone}?text=${msg}`, '_blank');
      closeWaiterModal();
      // 🧾 Nudge al pedir la cuenta (lógica en orderTracking.js).
      scheduleBillNudgeMod(type, menuSnapshot());
    }

    // (nudge de cuenta: scheduleBillNudge en orderTracking.js)

    // Detect slug
    function getSlug() {
      const urlParams = new URLSearchParams(window.location.search);
      if (urlParams.get('slug')) return urlParams.get('slug');
      const parts = window.location.pathname.split('/');
      const mIndex = parts.indexOf('m');
      if (mIndex !== -1 && parts[mIndex + 1]) {
        return parts[mIndex + 1];
      }
      return 'demo';
    }

    // Sucursal activa desde la URL (?branch= / ?sucursal=) para telemetría granular
    function getActiveBranchId() {
      const urlParams = new URLSearchParams(window.location.search);
      return urlParams.get('branch') || urlParams.get('sucursal') || '';
    }

    // Analítica unificada fire-and-forget: contadores legacy + telemetría rica
    // (dish_click / order_placed con amount) en el canal público.
    // Consentimiento (Ley 18.331): viaja el estado del banner de cookies para
    // que el servidor descarte lo puramente analítico con 'necessary'.
    function trackPublicEvent(event, extra = {}) {
      const slug = getSlug();
      if (!slug) return;
      let consent = null;
      try {
        consent = localStorage.getItem('scango_cookie_consent');
      } catch (e) { /* storage bloqueado */ }
      const body = {
        slug,
        event,
        branchId: getActiveBranchId() || undefined,
        consent: consent === 'all' || consent === 'necessary' ? consent : undefined
      };
      Object.assign(body, extra || {});
      fetch('/api/public/analytics/event', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      }).catch(() => {});
    }

    // Footer viral (F4): la carta real invita a crear la propia. El click se
    // registra con `sendBeacon` porque la navegación al landing cortaría un
    // fetch normal (el evento se perdería justo en el momento que importa).
    function trackViralCtaClick() {
      const slug = getSlug();
      if (!slug) return;
      let consent = null;
      try {
        consent = localStorage.getItem('scango_cookie_consent');
      } catch (e) { /* storage bloqueado */ }
      const body = {
        slug,
        event: 'scango_cta_click',
        consent: consent === 'all' || consent === 'necessary' ? consent : undefined
      };
      try {
        if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
          const blob = new Blob([JSON.stringify(body)], { type: 'application/json' });
          if (navigator.sendBeacon('/api/public/analytics/event', blob)) return;
        }
      } catch (e) { /* sigue el fetch */ }
      trackPublicEvent('scango_cta_click');
    }

    function renderViralFooter() {
      const el = document.getElementById('viralFooter');
      if (!el) return;
      applyViralFooter(el, restaurantData, {
        appUrl: window.location.origin,
        onTrack: () => trackViralCtaClick()
      });
    }

    // Offline resilience banner
    function showOfflineBanner(isOffline, customMsg) {
      let banner = document.getElementById('offlineNoticeBanner');
      if (!banner) {
        banner = document.createElement('div');
        banner.id = 'offlineNoticeBanner';
        banner.setAttribute('role', 'alert');
        banner.style.cssText = 'position:fixed; bottom:16px; left:50%; transform:translateX(-50%); z-index:9999; background:rgba(229,62,62,0.92); color:#fff; font-size:12px; font-weight:600; padding:8px 16px; border-radius:20px; box-shadow:0 4px 12px rgba(0,0,0,0.4); display:flex; align-items:center; gap:8px; backdrop-filter:blur(4px); transition:opacity .3s ease;';
        document.body.appendChild(banner);
      }
      if (isOffline) {
        banner.innerHTML = `<span>⚠️</span> <span>${escapeHtml(customMsg || 'Sin conexión a internet. Mostrando carta guardada.')}</span>`;
        banner.style.display = 'flex';
        banner.style.opacity = '1';
      } else {
        banner.style.background = 'rgba(56,161,105,0.92)';
        banner.innerHTML = '<span>✓</span> <span>Conexión restablecida</span>';
        setTimeout(() => {
          if (banner) banner.style.display = 'none';
        }, 2500);
      }
    }

    window.addEventListener('offline', () => showOfflineBanner(true));
    window.addEventListener('online', () => showOfflineBanner(false));

    // Avisa que la carta ya está disponible para que componentes que dependen de
    // restaurantData (p. ej. la barra de idioma) se re-rendericen.
    function notifyMenuReady() {
      try {
        window.dispatchEvent(new CustomEvent('scango:menu-ready'));
      } catch (e) {}
      updateTableServiceUI();
      renderDemoThemeBar();
      applyFilterBarMode();
      renderViralFooter();
      maybeShowReorderFab();
      maybeOpenReviewFromLink();
      maybeOpenDishDeepLink();
      updatePickupScheduleBox();
    }

    // ── Snapshot único para submódulos (única construcción de ctx) ─────────
    // El estado vivo sigue en este scope; cada llamada a un submódulo recibe
    // un snapshot fresco (buildMenuSnapshot en menu/menuState.js). Antes
    // había 5 ctx ad-hoc (trackingCtx, renderCtx, upsellCtx + 2 inline).
    function menuSnapshot() {
      return buildMenuSnapshot({
        restaurantData,
        cart,
        selectedCategory,
        selectedDietFilter,
        deliveryFee,
        appliedCoupon,
        tipPercent,
        tipCustom,
        pickupScheduledFor: getPickupScheduledFor(),
        getSlug,
        selectCategory,
        openReviewModal: () => openSmartReviewModal(),
        showToast,
        renderWeddingItinerary,
        renderGuestInvite,
        areMenuOrdersEnabled,
        updateTableServiceUI,
        getDishCartQuantity,
        getDishModifierGroups,
        sortWeatherCategories,
        sortWeatherDishes,
        renderDietaryFilters,
        isRestaurantOpenNow,
        getCustomerPhone,
        toOrderItemPayload,
        getCaptchaToken,
        saveOrderTracking,
        showOrderTrackingFab,
        // orderSubmit llama con (items); el módulo guarda por slug del local.
        saveReorderSnapshot: (items) => saveReorderSnapshot(getSlug(), items),
        trackPublicEvent,
        getActiveWeatherContext,
        isMozoVirtualEnabled,
        addDishToCart,
        updateCartUI,
        renderDishes,
        renderCartModalList,
        formatMenuPrice
      });
    }

    // ── Seguimiento del pedido + nudges (lógica en orderTracking.js) ──────
    // menu.js conserva wrappers del MISMO nombre (contratos window/binder
    // intactos); el estado vive en el módulo.
    function saveOrderTracking(entry) { return saveOrderTrackingMod(entry); }
    function showOrderTrackingFab() { return showOrderTrackingFabMod(); }
    function initOrderTracking() { return initOrderTrackingMod(menuSnapshot()); }
    function openOrderTracking() { return openOrderTrackingMod(menuSnapshot()); }
    function closeOrderTracking() { return closeOrderTrackingMod(); }
    function refreshOrderTracking() { return refreshOrderTrackingMod(menuSnapshot()); }
    function openReviewNudge() { return openReviewNudgeMod(menuSnapshot()); }
    function selectTrackedOrder(token) { return selectTrackedOrderMod(token, menuSnapshot()); }
    function forgetOrderTracking() { return forgetOrderTrackingMod(); }
    function reopenOrderWhatsApp() { return reopenOrderWhatsAppMod(menuSnapshot()); }
    function maybeOpenDishDeepLink() { return maybeOpenDishDeepLinkMod(menuSnapshot()); }
    function maybeOpenReviewFromLink() { return maybeOpenReviewFromLinkMod(menuSnapshot()); }
    function flashDishCard(dishId, deps) { return flashDishCardMod(dishId, { selectCategory, ...(deps || {}) }); }

    // ── #5 "Pedir de nuevo" (lógica de snapshot/plan en reorder.js) ────────
    // El comensal repite su último pedido confirmado en ESTE local: el
    // snapshot se guarda al confirmar el pedido (orderSubmit.js) y el plan
    // re-agrega por el flujo de carrito existente, saltando agotados /
    // platos que ya no están / fuera de horario con aviso honesto.
    function saveReorderSnapshot(slug, items) { return saveReorderForSlugMod(slug, items || []); }
    function reorderLastOrder() {
      if (!areMenuOrdersEnabled()) return;
      const snapshot = getReorderForSlugMod(getSlug());
      if (!snapshot) return;
      const plan = buildReorderPlanMod(snapshot, {
        dishes: restaurantData.dishes || [],
        getDishGroups: (dish) => getDishModifierGroups(dish),
        isDishAvailableNow: (dish) => getDishScheduleStatus(dish).isAvailable
      });
      if (!plan.lines.length) {
        // Nada repetible (todo agotado/fuera de horario/ya no existe): honesto.
        showToast(describeReorderPlanMod(plan));
        return;
      }
      // addDishToCart agrega UNA unidad (y atribuye en mesa grupal): repetir
      // qty veces es la semántica exacta en modo solo y grupal sin tocar el
      // GroupCartManager.
      for (const line of plan.lines) {
        for (let added = 0; added < line.quantity; added++) {
          addDishToCart(line.dish, line.note, line.choices);
        }
      }
      updateCartUI();
      renderDishes();
      renderCartModalList();
      // Telemetría del CTA: tipo crudo (no mueve visitas/órdenes/ticket).
      trackPublicEvent('reorder_click', { lines: plan.lines.length, skipped: plan.skipped.length });
      showToast(describeReorderPlanMod(plan));
      openCartModal();
    }
    // FAB 🔁: visible solo con snapshot repetible de ESTE local + pedidos
    // habilitados (vitrina nunca lo muestra) + al menos una línea reconstruible.
    function maybeShowReorderFab() {
      const fab = document.getElementById('reorderFab');
      if (!fab) return;
      let show = false;
      if (areMenuOrdersEnabled()) {
        const snapshot = getReorderForSlugMod(getSlug());
        if (snapshot) {
          const plan = buildReorderPlanMod(snapshot, {
            dishes: restaurantData.dishes || [],
            getDishGroups: (dish) => getDishModifierGroups(dish),
            isDishAvailableNow: (dish) => getDishScheduleStatus(dish).isAvailable
          });
          show = plan.lines.length > 0;
        }
      }
      fab.style.display = show ? 'flex' : 'none';
      updateFabVisibility();
    }

    // Fetch Restaurant Menu with Client-Side Timeout & Branch-Aware Caching
    async function loadMenu() {
      const slug = getSlug();
      const urlParams = new URLSearchParams(window.location.search);
      const branch = urlParams.get('branch') || urlParams.get('sucursal') || '';
      const cacheKey = 'scango_cached_menu_' + slug + (branch ? '_' + branch : '');

      // Check local storage for interactive demo mode
      if (slug === 'demo') {
        try {
          const localDemo = localStorage.getItem('scango_demo_restaurant');
          if (localDemo) {
            restaurantData = JSON.parse(localDemo);
            renderHeader();
            renderCategories();
            renderDishes();
            notifyMenuReady();
            maybeAutoEnterStoriesMod();
          }
        } catch (e) {}
      }

      // Timeout AbortController to prevent freezing on extreme server latency during peak service (3.5s limit)
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timeoutId = controller ? setTimeout(() => controller.abort(), 3500) : null;

      try {
        const fetchUrl = `/api/menu/${slug}${window.location.search}`;
        const res = await fetch(fetchUrl, { signal: controller ? controller.signal : undefined });
        if (timeoutId) clearTimeout(timeoutId);

        if (!res.ok) {
          if (restaurantData) return;
          if (res.status === 402) {
            renderUnavailable('El menú se encuentra temporalmente en actualización. Por favor consulta al mozo o en la barra.');
            return;
          }
          renderUnavailable('Restaurante no encontrado.');
          return;
        }
        const data = await res.json();
        restaurantData = data.restaurant;
        try {
          localStorage.setItem(cacheKey, JSON.stringify(data.restaurant));
          localStorage.setItem('scango_cached_menu_' + slug, JSON.stringify(data.restaurant));
        } catch (e) {}
        renderHeader();
        renderCategories();
        renderDishes();
        notifyMenuReady();
        maybeAutoEnterStoriesMod();
        // Track visit analytics
        fetch('/api/public/analytics/event', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ slug, event: 'visit' })
        }).catch(() => {});
      } catch (err) {
        if (timeoutId) clearTimeout(timeoutId);
        if (!restaurantData) {
          try {
            const cached = localStorage.getItem(cacheKey) || localStorage.getItem('scango_cached_menu_' + slug) || (slug === 'demo' ? localStorage.getItem('scango_demo_restaurant') : null);
            if (cached) {
              restaurantData = JSON.parse(cached);
              renderHeader();
              renderCategories();
              renderDishes();
              notifyMenuReady();
              maybeAutoEnterStoriesMod();
              showOfflineBanner(true, 'Modo sin conexión: mostrando carta guardada');
              return;
            }
          } catch (e) {}
          renderUnavailable('No se pudo conectar con el servidor.');
        }
      }
    }

    // Live sync via postMessage from Studio Editor (real-time preview)
    window.addEventListener('message', (event) => {
      if (event.data && (event.data.type === 'UPDATE_LIVE_PREVIEW' || event.data.type === 'UPDATE_RESTAURANT')) {
        const updated = event.data.data || event.data.restaurant;
        if (!updated) return;
        // Merge or replace restaurantData
        restaurantData = Object.assign({}, restaurantData || {}, updated);
        renderHeader();
        renderCategories();
        renderDishes();
        notifyMenuReady();
        maybeAutoEnterStoriesMod();
      }
    });

    function renderUnavailable(msg) {
      document.getElementById('restaurantName').textContent = 'Menú no disponible';
      document.getElementById('dishesContainer').innerHTML = `
        <div style="text-align:center; padding:50px 20px; background:#1C2723; border:1px solid rgba(255,255,255,0.1); border-radius:12px;">
          <p style="color:#ECC94B; font-size:1.1rem; margin-bottom:10px;">📋 Aviso del establecimiento</p>
          <p style="color:#CBD5E0;">${msg}</p>
        </div>
      `;
    }

    function renderHeader() {
      return renderHeaderMod(menuSnapshot());
    }

    function getActiveWeatherContext() {
      const context = restaurantData?.weatherContext;
      return restaurantData?.smartWeatherEnabled === true &&
        ['muy_frio', 'frio', 'templado', 'caluroso', 'muy_caluroso'].includes(context)
        ? context
        : null;
    }

    function sortWeatherDishes(dishes) {
      const context = getActiveWeatherContext();
      if (!context) return dishes;
      return dishes.map((dish, index) => ({ dish, index }))
        .sort((left, right) => {
          const leftMatch = (left.dish.weatherTags || []).includes(context) ? 1 : 0;
          const rightMatch = (right.dish.weatherTags || []).includes(context) ? 1 : 0;
          return rightMatch - leftMatch || left.index - right.index;
        })
        .map(entry => entry.dish);
    }

    function sortWeatherCategories(categories, dishes) {
      const context = getActiveWeatherContext();
      if (context !== 'muy_caluroso' && context !== 'muy_frio') return categories;
      const pattern = context === 'muy_caluroso'
        ? /bebid|drink|helad|refresc|limonad|cervez|fr[ií]a|fr[ií]os/i
        : /sopa|caldo|guis|estofad|infusi|caliente|caf[eé]/i;
      return categories.map((category, index) => {
        const categoryDishes = dishes.filter(dish => dish.categoryId === category.id);
        const tagged = categoryDishes.some(dish => (dish.weatherTags || []).includes(context));
        return { category, index, priority: tagged || pattern.test(category.name || '') ? 1 : 0 };
      }).sort((left, right) => right.priority - left.priority || left.index - right.index)
        .map(entry => entry.category);
    }

    function renderCategories() {
      const pillsContainer = document.getElementById('categoryPills');
      const dishes = restaurantData.dishes || [];
      // Ocultar categorías sin platos: un pill que solo lleva a "Sección sin platos"
      // no aporta nada. (Los filtros dietéticos ya se autoocultan en renderDietaryFilters.)
      const cats = sortWeatherCategories(restaurantData.categories || [], dishes)
        .filter(c => dishes.some(d => d.categoryId === c.id));
      const hasFeatured = dishes.some(d => d.tags && d.tags.includes('star'));

      let html = `<button class="cat-pill ${selectedCategory === 'ALL' ? 'active' : ''}" aria-pressed="${selectedCategory === 'ALL'}" data-js-click="selectCategory|ALL">Todos</button>`;
      if (hasFeatured) {
        html += `<button class="cat-pill ${selectedCategory === 'POPULAR' ? 'active' : ''}" aria-pressed="${selectedCategory === 'POPULAR'}" data-js-click="toggleCategory|POPULAR" style="color:var(--chalk-gold-ink, var(--chalk-gold)); border-color:var(--border-gold);"><span class="pill-emoji" aria-hidden="true">⭐</span> Populares</button>`;
      }

      cats.forEach(c => {
        html += `<button class="cat-pill ${selectedCategory === c.id ? 'active' : ''}" aria-pressed="${selectedCategory === c.id}" data-cat-id="${escapeHtml(c.id)}" data-js-click="toggleCategory|this.dataset.catId">${escapeHtml(c.name)}</button>`;
      });
      pillsContainer.innerHTML = html;
    }

    function selectCategory(catId) {
      selectedCategory = catId;
      document.querySelectorAll('#categoryPills .cat-pill').forEach(btn => {
        const isSelected = (catId === 'ALL' && btn.textContent.trim() === 'Todos') ||
                           (catId === 'POPULAR' && btn.textContent.trim().includes('Populares')) ||
                           (restaurantData.categories && (restaurantData.categories.find(c => c.id === catId) || {}).name === btn.textContent.trim());
        btn.classList.toggle('active', isSelected);
        btn.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
      });
      renderDishes();
    }

    /**
     * Toggle de categoría desde las pills: tocar la categoría ya activa la
     * deselecciona y devuelve el menú a "Todos". El modal de categorías sigue
     * usando selectCategory (siempre selecciona, nunca deselecciona).
     */
    function toggleCategory(catId) {
      if (catId && catId !== 'ALL' && selectedCategory === catId) {
        selectCategory('ALL');
        return;
      }
      selectCategory(catId);
    }

    let selectedDietFilter = 'ALL';

    const DIET_FILTER_MAP = {
      veggie: ['veggie', 'vegetariano'],
      vegan: ['vegan', 'vegano'],
      celiac: ['celiac', 'singluten'],
      sinlactosa: ['sinlactosa'],
      picante: ['picante']
    };

    function getAvailableDietFilters() {
      const dishes = restaurantData.dishes || [];
      const available = new Set(['ALL']);
      Object.entries(DIET_FILTER_MAP).forEach(([key, tags]) => {
        const hasMatch = dishes.some(d => !d.outOfStock && d.tags && d.tags.some(t => tags.includes(t)));
        if (hasMatch) available.add(key);
      });
      return available;
    }

    function renderDietaryFilters() {
      const container = document.getElementById('dietaryFilterPills');
      if (!container) return;
      const available = getAvailableDietFilters();
      container.querySelectorAll('.cat-pill').forEach(btn => {
        const isAll = btn.textContent.includes('Todos');
        const isVeggie = btn.textContent.includes('Vegetariano');
        const isVegan = btn.textContent.includes('Vegano');
        const isCeliac = btn.textContent.includes('Sin TACC');
        const isSinLactosa = btn.textContent.includes('Sin Lactosa');
        const isPicante = btn.textContent.includes('Picante');

        let key = null;
        if (isAll) key = 'ALL';
        else if (isVeggie) key = 'veggie';
        else if (isVegan) key = 'vegan';
        else if (isCeliac) key = 'celiac';
        else if (isSinLactosa) key = 'sinlactosa';
        else if (isPicante) key = 'picante';

        if (key) {
          btn.setAttribute('aria-pressed', selectedDietFilter === key ? 'true' : 'false');
        }
        if (key && !available.has(key)) {
          btn.style.display = 'none';
        } else {
          btn.style.display = '';
        }
      });
    }

    function selectDietFilter(diet) {
      const available = getAvailableDietFilters();
      // Toggle: tocar el filtro ya activo lo deselecciona y vuelve a "Todos los estilos".
      if (diet !== 'ALL' && selectedDietFilter === diet) {
        diet = 'ALL';
      }
      if (!available.has(diet)) {
        selectedDietFilter = 'ALL';
      } else {
        selectedDietFilter = diet;
      }
      document.querySelectorAll('#dietaryFilterPills .cat-pill').forEach(btn => {
        const isSel = (selectedDietFilter === 'ALL' && btn.textContent.includes('Todos')) ||
                      (selectedDietFilter === 'veggie' && btn.textContent.includes('Vegetariano')) ||
                      (selectedDietFilter === 'vegan' && btn.textContent.includes('Vegano')) ||
                      (selectedDietFilter === 'celiac' && btn.textContent.includes('Sin TACC')) ||
                      (selectedDietFilter === 'sinlactosa' && btn.textContent.includes('Sin Lactosa')) ||
                      (selectedDietFilter === 'picante' && btn.textContent.includes('Picante'));
        btn.classList.toggle('active', isSel);
        btn.setAttribute('aria-pressed', isSel ? 'true' : 'false');
      });
      renderDishes();
    }

    function clearSearchFilter() {
      const input = document.getElementById('searchFilter');
      if (input) input.value = '';
      const btnClear = document.getElementById('btnClearSearch');
      if (btnClear) btnClear.style.display = 'none';
      renderDishes();
    }

    // Render de la carta: lógica en menu/menuRender.js con snapshot explícito;
    // acá quedan wrappers del mismo nombre (renders internos, tests y binder).
    function getDishScheduleStatus(d) { return getDishScheduleStatusMod(d); }
    function renderChefSpecials() { return renderChefSpecialsMod(menuSnapshot()); }
    function renderDishes() { return renderDishesMod(menuSnapshot()); }
    function renderSingleDishCard(d, currency) { return renderSingleDishCardMod(menuSnapshot(), d, currency); }
    function renderGuestInvite() { return renderGuestInviteMod(menuSnapshot()); }
    function renderWeddingItinerary() { return renderWeddingItineraryMod(menuSnapshot()); }

    function filterDishes() {
      renderDishes();
    }

    // Turnstile invisible (Cloudflare): anti-spam del alta de pedidos sin
    // fricción para el comensal (sin checkbox). Solo se carga si el
    // despliegue expone sitekey en /api/public/captcha-config.
    let turnstileSitekeyPromise = null;
    let turnstileWidgetId = null;
    let pendingCaptchaResolve = null;
    function getTurnstileSitekey() {
      if (!turnstileSitekeyPromise) {
        turnstileSitekeyPromise = fetch('/api/public/captcha-config')
          .then((res) => res.json())
          .then((body) => (body && body.sitekey) || '')
          .catch(() => '');
      }
      return turnstileSitekeyPromise;
    }
    function ensureTurnstileWidget(sitekey) {
      if (turnstileWidgetId !== null) return Promise.resolve(turnstileWidgetId);
      return new Promise((resolve) => {
        try {
          let box = document.getElementById('turnstileBox');
          if (!box) {
            box = document.createElement('div');
            box.id = 'turnstileBox';
            box.style.display = 'none';
            document.body.appendChild(box);
          }
          const renderNow = () => {
            try {
              turnstileWidgetId = window.turnstile.render(box, {
                sitekey,
                size: 'invisible',
                callback: (token) => {
                  if (pendingCaptchaResolve) {
                    pendingCaptchaResolve(typeof token === 'string' ? token : '');
                    pendingCaptchaResolve = null;
                  }
                },
                'expired-callback': () => {
                  if (pendingCaptchaResolve) {
                    pendingCaptchaResolve('');
                    pendingCaptchaResolve = null;
                  }
                }
              });
              resolve(turnstileWidgetId);
            } catch (e) {
              resolve(null);
            }
          };
          if (window.turnstile && typeof window.turnstile.render === 'function') {
            renderNow();
            return;
          }
          const script = document.createElement('script');
          script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
          script.async = true;
          script.defer = true;
          script.onload = renderNow;
          script.onerror = () => resolve(null);
          document.head.appendChild(script);
          setTimeout(() => resolve(turnstileWidgetId), 8000);
        } catch (e) {
          resolve(null);
        }
      });
    }
    async function getCaptchaToken() {
      // Sin consentimiento de terceros no se carga Turnstile (ver /cookies):
      // el pedido igual se envía y el backend decide (403 solo si lo exige).
      if (window.CookieConsent && !window.CookieConsent.hasThirdPartyConsent()) {
        if (!getCaptchaToken._warned) {
          getCaptchaToken._warned = true;
          showToast('Aceptá las cookies para el control anti-robots (abajo).');
          window.CookieConsent.show();
        }
        return '';
      }
      try {
        const sitekey = await getTurnstileSitekey();
        if (!sitekey) return '';
        const widgetId = await ensureTurnstileWidget(sitekey);
        if (widgetId === null || !window.turnstile) return '';
        return await new Promise((resolve) => {
          let done = false;
          const finish = (t) => {
            if (done) return;
            done = true;
            pendingCaptchaResolve = null;
            resolve(typeof t === 'string' ? t : '');
          };
          pendingCaptchaResolve = finish;
          try {
            if (typeof window.turnstile.executeAsync === 'function') {
              window.turnstile.executeAsync(widgetId).then(finish, () => finish(''));
            } else {
              window.turnstile.execute(widgetId);
            }
          } catch (e) {
            finish('');
          }
          setTimeout(() => finish(''), 8000);
        });
      } catch (e) {
        return '';
      }
    }

    // Toast notification helper
    function showToast(message, type = 'success') {
      let toast = document.getElementById('scangoToast');
      if (!toast) {
        toast = document.createElement('div');
        toast.id = 'scangoToast';
        toast.style.cssText = 'position:fixed; bottom:100px; left:50%; transform:translateX(-50%); background:#1a2e25; color:#ECC94B; padding:10px 20px; border-radius:20px; font-size:0.85rem; font-weight:700; z-index:99999; box-shadow:0 8px 24px rgba(0,0,0,0.4); border:1px solid rgba(236,201,75,0.3); opacity:0; transition:opacity 0.3s ease; pointer-events:none;';
        document.body.appendChild(toast);
      }
      toast.textContent = message;
      toast.style.opacity = '1';
      clearTimeout(toast._timeout);
      toast._timeout = setTimeout(() => { toast.style.opacity = '0'; }, 2000);
    }

    // Cart Handlers
    function addToCart(dishId) {
      if (!areMenuOrdersEnabled()) return; // vitrina: la carta solo muestra
      const dish = restaurantData.dishes.find(d => d.id === dishId);
      // F3: el agotado de HOY (derivado del stock diario) bloquea igual que
      // el manual del dueño — el botón ya está disabled, este es el guard real.
      if (!dish || dish.outOfStock || dish.soldOutToday) return;
      const sched = getDishScheduleStatus(dish);
      if (!sched.isAvailable) {
        alert(`Este plato no se encuentra disponible en este horario (${sched.reason || 'Fuera de horario'}).`);
        return;
      }

      // Telemetría: interacción con plato → ranking de Top Platos en Studio
      trackPublicEvent('dish_click', { dishId: dish.id });

      openDishNoteModal({ mode: 'add', dishId });
    }

    /**
     * Quita una unidad de un plato desde la tarjeta de la carta (botón −).
     * Sólo aparece en la tarjeta cuando el plato ya está en el carrito.
     * En mesa grupal respeta la autoría: cada comensal quita lo suyo.
     */
    function removeFromCart(dishId) {
      if (!areMenuOrdersEnabled() || !dishId) return;
      const entries = Object.entries(cart)
        .filter(([, item]) => item && item.dish && item.dish.id === dishId);
      if (!entries.length) return;

      const manager = window.groupCartManagerInstance;
      const isGroup = Boolean(manager && manager.isGroupActive());
      const editable = isGroup && typeof manager.canEditItem === 'function'
        ? entries.filter(([, item]) => manager.canEditItem(item))
        : entries;
      const pool = editable.length ? editable : entries;
      // Última línea agregada de ese plato (la más reciente).
      const [cartItemId] = pool[pool.length - 1];
      changeCartQty(cartItemId, -1);
    }

    function openDishNoteModal(action) {
      pendingDishNoteAction = action;
      const dish = action.mode === 'edit'
        ? cart[action.cartItemId]?.dish
        : restaurantData.dishes.find(item => item.id === action.dishId);
      if (!dish) return;

      document.getElementById('dishNoteTitle').textContent = action.mode === 'edit'
        ? 'Editar nota del plato'
        : 'Personalizar el plato';
      document.getElementById('dishNoteDishName').textContent = dish.name;
      // Copy del campo de notas según rubro: en heladería el ejemplo de
      // cocina ("sin cebolla") no tiene sentido → se adapta al producto.
      const noteCopy = getDishNoteCopyMod(restaurantData || {});
      const noteLabel = document.querySelector('#dishNoteModal label[for="dishNoteInput"]');
      if (noteLabel) noteLabel.textContent = noteCopy.label;
      document.getElementById('dishNoteInput').placeholder = noteCopy.placeholder;
      document.getElementById('dishNoteInput').value = action.mode === 'edit'
        ? (cart[action.cartItemId].note || '')
        : '';
      renderDishChoiceFields(dish, action.mode === 'edit' ? cart[action.cartItemId] : null);
      document.getElementById('dishNoteConfirm').textContent = action.mode === 'edit'
        ? 'Guardar nota'
        : 'Agregar al carrito';

      const modal = document.getElementById('dishNoteModal');
      // Foco inicial y aria-hidden: los gestiona el enhancer compartido (modalA11y.js).
      modal.classList.add('active');
    }

    function closeDishNoteModal() {
      const modal = document.getElementById('dishNoteModal');
      // Foco restaurado y aria-hidden: los gestiona el enhancer compartido (modalA11y.js).
      modal.classList.remove('active');
      pendingDishNoteAction = null;
    }

    function confirmDishNote() {
      if (!pendingDishNoteAction) return;

      const note = document.getElementById('dishNoteInput').value.trim().slice(0, 250);
      const action = pendingDishNoteAction;
      const dish = action.mode === 'edit' ? cart[action.cartItemId]?.dish : restaurantData.dishes.find(item => item.id === action.dishId);
      const choices = readDishChoiceSelections(dish);
      if (!choices.valid) {
        const error = document.getElementById('dishChoiceError');
        if (error) error.textContent = choices.error;
        return;
      }

      if (action.mode === 'edit') {
        const item = cart[action.cartItemId];
        if (item) {
          item.note = note;
          item.choices = choices.selections;
        }
      } else {
        if (dish) addDishToCart(dish, note, choices.selections);
      }

      closeDishNoteModal();
      updateCartUI();
      renderDishes();
      if (document.getElementById('cartModal').classList.contains('active')) {
        renderCartModalList();
      }
    }

    function getDishModifierGroups(dish) {
      const definitions = restaurantData.modifierGroups || [];
      const assigned = (dish.modifierGroupIds || [])
        .map(id => definitions.find(group => group.id === id))
        .filter(group => group && group.active !== false);
      const embedded = (dish.modifierGroups || []).filter(group => group.active !== false);
      if (assigned.length || embedded.length) return [...assigned, ...embedded];

      const legacyGroups = [];
      if ((dish.proteinOptions || []).length) {
        legacyGroups.push({
          id: `legacy_protein_${dish.id}`,
          name: 'Proteína',
          kind: 'protein',
          selectionMode: 'single',
          required: Boolean(dish.proteinSelectionRequired),
          minSelections: dish.proteinSelectionRequired ? 1 : 0,
          maxSelections: 1,
          options: dish.proteinOptions
        });
      }
      if ((dish.variants || []).length) {
        const split = dish.variantSelectionMode === 'quantity_split';
        const name = String(dish.name || '').toLowerCase();
        const inferredUnits = /media\s+docena|1\/2\s*docena|\b6\s*(?:unidades|un\.?|empanadas)\b/.test(name)
          ? 6
          : (/\bdocena\b|\b12\s*(?:unidades|un\.?|empanadas)\b/.test(name) ? 12 : (/\b3\s*(?:unidades|un\.?|empanadas)\b|\btr[ií]o\b/.test(name) ? 3 : 1));
        const configuredUnits = parseInt(dish.variantsPerItem, 10) || 0;
        legacyGroups.push({
          id: `legacy_variants_${dish.id}`,
          name: split ? 'Sabores' : 'Variante',
          kind: split ? 'flavor' : 'variant',
          selectionMode: split ? 'quantity_split' : 'single',
          required: Boolean(dish.variantsRequired),
          minSelections: dish.variantsRequired ? 1 : 0,
          maxSelections: split ? 100 : 1,
          unitsPerSelection: !configuredUnits || (configuredUnits === 1 && inferredUnits > 1) ? inferredUnits : configuredUnits,
          options: dish.variants
        });
      }
      return legacyGroups;
    }

    function getSavedGroupSelections(cartItem, groupId) {
      return cartItem?.choices?.find(choice => choice.groupId === groupId)?.selections || [];
    }

    function getSelectedPackageUnits(groups, cartItem) {
      const packageGroup = groups.find(group => group.kind === 'presentation');
      if (!packageGroup) return null;
      const selected = getSavedGroupSelections(cartItem, packageGroup.id)[0];
      return packageGroup.options.find(option => option.id === selected?.optionId)?.unitsIncluded || null;
    }

    function renderDishChoiceFields(dish, cartItem) {
      const container = document.getElementById('dishChoiceContainer');
      const groups = getDishModifierGroups(dish).sort((left, right) => Number(right.kind === 'presentation') - Number(left.kind === 'presentation'));
      const packageUnits = getSelectedPackageUnits(groups, cartItem);
      const savedSelections = new Map((cartItem?.choices || []).map(choice => [choice.groupId, choice.selections]));
      let html = '';

      groups.forEach(group => {
        const choices = savedSelections.get(group.id) || [];
        const choicesById = new Map(choices.map(choice => [choice.optionId, choice]));
        const options = (group.options || []).filter(option => option.active !== false);
        if (!options.length) return;
        const requiredLabel = group.required ? ' *' : ' (opcional)';
        const legend = group.kind === 'presentation' ? 'Elegí la presentación' : group.name;
        html += `<fieldset class="dish-choice-group" data-choice-group="${escapeHtml(group.id)}"><legend class="dish-choice-legend">${escapeHtml(legend)}${requiredLabel}</legend><div class="dish-choice-list">`;

        if (group.selectionMode === 'single') {
          if (!group.required) {
            html += `<label class="dish-choice-option"><input type="radio" class="dish-choice-input" name="group_${escapeHtml(group.id)}" data-group-id="${escapeHtml(group.id)}" value=""> Sin preferencia</label>`;
          }
          html += options.map(option => {
            const saved = choicesById.get(option.id);
            const packageLabel = group.kind === 'presentation';
            const price = packageLabel ? option.priceCents : option.priceDeltaCents;
            const priceLabel = Number(price) > 0 ? (packageLabel ? formatOptionPrice(price) : `+${formatOptionPrice(price)}`) : '';
            const detail = packageLabel && option.unitsIncluded ? `${option.unitsIncluded} unidades` : '';
            return `<label class="dish-choice-option"><input type="radio" class="dish-choice-input" name="group_${escapeHtml(group.id)}" data-group-id="${escapeHtml(group.id)}" data-option-id="${escapeHtml(option.id)}" data-selection-mode="single" value="${escapeHtml(option.id)}" ${saved ? 'checked' : ''} data-js-change="updateModifierSplitTotals"><span>${escapeHtml(option.name)}${detail ? ` · ${detail}` : ''}</span>${priceLabel ? `<span class="dish-choice-price">${priceLabel}</span>` : ''}</label>`;
          }).join('');
        } else if (group.selectionMode === 'multiple') {
          html += options.map(option => {
            const selected = choicesById.has(option.id);
            const priceLabel = Number(option.priceDeltaCents) > 0 ? `+${formatOptionPrice(option.priceDeltaCents)}` : '';
            return `<label class="dish-choice-option"><input type="checkbox" class="dish-choice-input" data-group-id="${escapeHtml(group.id)}" data-option-id="${escapeHtml(option.id)}" data-selection-mode="multiple" ${selected ? 'checked' : ''}><span>${escapeHtml(option.name)}</span>${priceLabel ? `<span class="dish-choice-price">${priceLabel}</span>` : ''}</label>`;
          }).join('');
        } else {
          const isSplit = group.selectionMode === 'quantity_split';
          const target = isSplit ? (packageUnits || group.unitsPerSelection || 1) : null;
          const waitingForPresentation = isSplit && groups.some(item => item.kind === 'presentation') && !packageUnits;
          if (isSplit) {
            html += `<p class="dish-split-hint" data-group-id="${escapeHtml(group.id)}">${waitingForPresentation ? 'Primero elegí la presentación.' : `Repartí ${target} ${target === 1 ? 'unidad' : 'unidades'} en ${escapeHtml(group.name.toLowerCase())}.`}</p>`;
          }
          html += options.map(option => {
            const saved = choicesById.get(option.id);
            const maxQuantity = isSplit ? target : (option.maxQuantity || 10);
            const priceLabel = Number(option.priceDeltaCents) > 0 ? `+${formatOptionPrice(option.priceDeltaCents)}${isSplit ? ' c/u' : ''}` : '';
            const inputId = `qty_${group.id}_${option.id}`;
            return `<div class="dish-choice-option dish-choice-quantity"><span>${escapeHtml(option.name)}${priceLabel ? `<small class="dish-choice-price">${priceLabel}</small>` : ''}</span><div class="dish-choice-stepper"><button type="button" class="dish-choice-step" data-js-click="adjustChoiceQuantity|${escapeHtml(group.id)}|${escapeHtml(option.id)}|-1" aria-label="Quitar ${escapeHtml(option.name)}">−</button><input id="${escapeHtml(inputId)}" type="number" class="dish-choice-input dish-choice-quantity-input ${isSplit ? 'dish-variant-count' : ''}" min="0" max="${maxQuantity}" step="1" value="${saved?.quantity || 0}" data-group-id="${escapeHtml(group.id)}" data-option-id="${escapeHtml(option.id)}" data-selection-mode="${escapeHtml(group.selectionMode)}" ${waitingForPresentation ? 'disabled' : ''} data-js-input="updateModifierSplitTotals" aria-label="Cantidad de ${escapeHtml(option.name)}"><button type="button" class="dish-choice-step" data-js-click="adjustChoiceQuantity|${escapeHtml(group.id)}|${escapeHtml(option.id)}|1" aria-label="Agregar ${escapeHtml(option.name)}" ${waitingForPresentation ? 'disabled' : ''}>+</button></div></div>`;
          }).join('');
          if (isSplit) html += `<output class="dish-variant-total" data-split-group="${escapeHtml(group.id)}" data-required="${target}"></output>`;
        }
        html += '</div></fieldset>';
      });

      if (html) html += '<p id="dishChoiceError" class="dish-choice-error" role="alert"></p>';
      container.innerHTML = html;
      updateModifierSplitTotals();
      updateDishChoiceSubmitState();
    }

    function adjustChoiceQuantity(groupId, optionId, delta) {
      const input = Array.from(document.querySelectorAll('.dish-choice-quantity-input'))
        .find(item => item.dataset.groupId === groupId && item.dataset.optionId === optionId);
      if (!input) return;
      const max = parseInt(input.max, 10) || 100;
      input.value = Math.max(0, Math.min(max, (parseInt(input.value, 10) || 0) + delta));
      updateModifierSplitTotals();
    }

    function formatOptionPrice(priceDeltaCents) {
      const price = Number(priceDeltaCents) / 100;
      return formatMenuPrice(price);
    }

    function formatMenuPrice(amount) {
      const price = Number(amount) || 0;
      const currency = restaurantData.currency || '$';
      if (Math.abs(price - Math.round(price)) > 0.000001) {
        return `${currency} ${price.toFixed(2)}`;
      }
      return (window.i18nManager && typeof window.i18nManager.formatPrice === 'function')
        ? window.i18nManager.formatPrice(price)
        : `${currency} ${price}`;
    }

    // Totales del carrito: un pedido 100% sin costo muestra "Sin costo"
    // en vez de una cifra $0 que confunde estéticamente.
    function formatTotalOrFree(amount) {
      return isFreePriceMod(amount) ? 'Sin costo' : formatMenuPrice(amount);
    }

    function getSelectedPresentationUnits(groups, selections) {
      const presentationGroup = groups.find(group => group.kind === 'presentation');
      if (!presentationGroup) return null;
      const selected = selections.find(choice => choice.groupId === presentationGroup.id)?.selections[0];
      return presentationGroup.options.find(option => option.id === selected?.optionId)?.unitsIncluded || null;
    }

    function updateModifierSplitTotals() {
      const groups = Array.from(document.querySelectorAll('[data-split-group]'));
      groups.forEach(output => {
        const groupId = output.dataset.splitGroup;
        const target = getCurrentPresentationUnits() || parseInt(output.dataset.required, 10) || 1;
        const hasPresentation = getDishModifierGroups(getCurrentDishForChoices() || {}).some(group => group.kind === 'presentation');
        const waitingForPresentation = hasPresentation && !getCurrentPresentationUnits();
        const inputs = Array.from(document.querySelectorAll('.dish-choice-quantity-input'))
          .filter(input => input.dataset.groupId === groupId);
        const selected = inputs.reduce((sum, input) => sum + (parseInt(input.value, 10) || 0), 0);
        inputs.forEach(input => {
          input.max = String(target);
          input.disabled = waitingForPresentation;
          const stepper = input.parentElement?.querySelectorAll('.dish-choice-step');
          if (stepper) stepper.forEach(button => { button.disabled = waitingForPresentation; });
        });
        const hint = output.closest('.dish-choice-group')?.querySelector('.dish-split-hint');
        if (hint) hint.textContent = waitingForPresentation
          ? 'Primero elegí la presentación.'
          : `Repartí ${target} ${target === 1 ? 'unidad' : 'unidades'} en ${(getDishModifierGroups(getCurrentDishForChoices() || {}).find(group => group.id === groupId)?.name || 'los sabores').toLowerCase()}.`;
        output.dataset.required = target;
        output.textContent = waitingForPresentation ? 'Elegí una presentación' : `${selected} de ${target} unidades asignadas`;
        output.classList.toggle('invalid', waitingForPresentation || selected !== target);
      });
      const error = document.getElementById('dishChoiceError');
      if (error) error.textContent = '';
      updateDishChoiceSubmitState();
    }

    function updateDishChoiceSubmitState() {
      const button = document.getElementById('dishNoteConfirm');
      const dish = getCurrentDishForChoices();
      if (!button || !dish) return;
      button.disabled = !readDishChoiceSelections(dish).valid;
    }

    function getCurrentDishForChoices() {
      if (!pendingDishNoteAction) return null;
      if (pendingDishNoteAction.mode === 'edit') return cart[pendingDishNoteAction.cartItemId]?.dish || null;
      return restaurantData.dishes.find(dish => dish.id === pendingDishNoteAction.dishId) || null;
    }

    function getCurrentPresentationUnits() {
      const dish = getCurrentDishForChoices();
      const groups = getDishModifierGroups(dish || {});
      const selectedInput = Array.from(document.querySelectorAll('.dish-choice-input[data-selection-mode="single"]:checked'))
        .find(input => groups.some(group => group.kind === 'presentation' && group.id === input.dataset.groupId));
      if (!selectedInput) return null;
      const group = groups.find(item => item.id === selectedInput.dataset.groupId);
      return group?.options.find(option => option.id === selectedInput.dataset.optionId)?.unitsIncluded || null;
    }

    function readDishChoiceSelections(dish) {
      if (!dish) return { valid: false, error: 'No se encontró el plato seleccionado.' };
      const groups = getDishModifierGroups(dish);
      const selections = groups.map(group => {
        const selected = Array.from(document.querySelectorAll('.dish-choice-input'))
          .filter(input => input.dataset.groupId === group.id && (input.type === 'radio' ? input.checked && input.dataset.optionId : input.type === 'checkbox' ? input.checked : Number(input.value) > 0))
          .map(input => ({ optionId: input.dataset.optionId, quantity: input.type === 'number' ? parseInt(input.value, 10) || 0 : 1 }));
        return { groupId: group.id, selections: selected };
      });

      for (const group of groups) {
        const selected = selections.find(choice => choice.groupId === group.id)?.selections || [];
        const count = selected.reduce((sum, option) => sum + (group.selectionMode === 'quantity' || group.selectionMode === 'quantity_split' ? option.quantity : 1), 0);
        if (group.required && !count) return { valid: false, error: `Elegí una opción para "${group.name}".` };
        if (count < (group.minSelections || 0) || count > (group.maxSelections || 100)) {
          return { valid: false, error: `La selección de "${group.name}" no cumple sus límites.` };
        }
      }

      const packageUnits = getSelectedPresentationUnits(groups, selections);
      for (const group of groups.filter(item => item.selectionMode === 'quantity_split')) {
        const selected = selections.find(choice => choice.groupId === group.id)?.selections || [];
        const total = selected.reduce((sum, option) => sum + option.quantity, 0);
        const target = packageUnits || group.unitsPerSelection || 1;
        if ((group.required || total > 0) && total !== target) {
          return { valid: false, error: `Las cantidades de "${group.name}" deben sumar ${target}.` };
        }
      }
      return { valid: true, selections: selections.filter(group => group.selections.length) };
    }

    function getCartUnitPrice(item) {
      const groups = getDishModifierGroups(item.dish);
      const presentationGroup = groups.find(group => group.kind === 'presentation');
      const presentationChoice = presentationGroup && item.choices?.find(choice => choice.groupId === presentationGroup.id)?.selections[0];
      const presentation = presentationGroup?.options.find(option => option.id === presentationChoice?.optionId);
      let priceInCents = presentation?.priceCents !== undefined
        ? presentation.priceCents
        : Math.round((Number(item.dish.price) || 0) * 100);
      for (const choice of item.choices || []) {
        const group = groups.find(itemGroup => itemGroup.id === choice.groupId);
        if (!group || group.kind === 'presentation') continue;
        for (const selection of choice.selections || []) {
          const option = group.options.find(itemOption => itemOption.id === selection.optionId);
          if (!option) continue;
          const multiplier = group.selectionMode === 'quantity' || group.selectionMode === 'quantity_split' ? selection.quantity : 1;
          priceInCents += (Number(option.priceDeltaCents) || 0) * multiplier;
        }
      }
      return priceInCents / 100;
    }

    function getCartOptionSummary(item) {
      const groups = getDishModifierGroups(item.dish);
      const parts = (item.choices || []).flatMap(choice => {
        const group = groups.find(candidate => candidate.id === choice.groupId);
        return (choice.selections || []).map(selection => {
          const option = group?.options.find(candidate => candidate.id === selection.optionId);
          if (!option) return null;
          const label = selection.quantity > 1 ? `${selection.quantity}x ${option.name}` : option.name;
          return group?.kind === 'presentation' ? label : `${group?.name || 'Opción'}: ${label}`;
        }).filter(Boolean);
      });
      const summary = parts.join(', ');
      const hasPackage = groups.some(group => group.kind === 'presentation');
      return item.qty > 1 && hasPackage && summary ? `Por paquete (${item.qty}): ${summary}` : summary;
    }

    // Vibración al agregar al carrito (comensales) — defensivo, respeta prefers-reduced-motion
    // y configurable por el dueño (restaurant.allowVibrationOnAdd, default ON).
    function triggerAddToCartVibration() {
      if (!restaurantData || restaurantData.allowVibrationOnAdd === false) return;
      if (typeof navigator.vibrate !== 'function') return;
      // Respeta la preferencia de movimiento reducido del usuario (a11y)
      try {
        const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
        if (mq.matches) return;
      } catch (e) { /* matchMedia no disponible */ }
      try {
        navigator.vibrate(45); // pulso corto 45ms
      } catch (e) { /* vibración bloqueada o no soportada */ }
    }

    function addDishToCart(dish, note, choices) {
      if (window.groupCartManagerInstance && window.groupCartManagerInstance.isGroupActive()) {
        const added = window.groupCartManagerInstance.addItem(dish, choices, note);
        if (added) {
          cart = window.groupCartManagerInstance.cart;
          triggerAddToCartVibration();
          return;
        }
      }

      const choicesKey = JSON.stringify(choices || []);
      const matchingItem = Object.values(cart).find(item => item.dish.id === dish.id && item.note === note && JSON.stringify(item.choices || []) === choicesKey);
      if (matchingItem) {
        matchingItem.qty += 1;
        triggerAddToCartVibration();
        return;
      }

      const cartItemId = `cart_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      cart[cartItemId] = { dish, qty: 1, note, choices: choices || [] };
      triggerAddToCartVibration();
    }

    function getDishCartQuantity(dishId) {
      return Object.values(cart)
        .filter(item => item.dish.id === dishId)
        .reduce((quantity, item) => quantity + item.qty, 0);
    }

    function editCartItemNote(cartItemId) {
      if (cart[cartItemId]) {
        if (window.groupCartManagerInstance && window.groupCartManagerInstance.isGroupActive()) {
          if (!window.groupCartManagerInstance.canEditItem(cart[cartItemId])) {
            alert(`Solo ${cart[cartItemId].orderedBy || 'quien lo pidió'} puede modificar notas de este plato.`);
            return;
          }
        }
        openDishNoteModal({ mode: 'edit', cartItemId });
      }
    }

    function changeCartQty(cartItemId, delta) {
      if (!cart[cartItemId]) return;

      // Restricción: Cada comensal solo puede editar o eliminar los platos creados bajo su propio nombre
      if (window.groupCartManagerInstance && window.groupCartManagerInstance.isGroupActive()) {
        const success = window.groupCartManagerInstance.changeQty(cartItemId, delta);
        if (!success) return;
        cart = window.groupCartManagerInstance.cart;
        updateCartUI();
        renderDishes();
        renderCartModalList();
        return;
      }

      cart[cartItemId].qty += delta;
      if (cart[cartItemId].qty <= 0) {
        delete cart[cartItemId];
      }
      updateCartUI();
      renderDishes();
      renderCartModalList();
    }

    // Sincronización en tiempo real desde GroupCartManager
    window.syncCartFromGroupManager = function(updatedCart, meta) {
      cart = updatedCart || {};
      updateCartUI();
      renderDishes();
      if (document.getElementById('cartModal')?.classList.contains('active')) {
        renderCartModalList();
      }
    };

    let lastAnnouncedCartCount = -1;
    function updateCartUI() {
      const totalCount = Object.values(cart).reduce((sum, item) => sum + item.qty, 0);
      const subtotal = Object.values(cart).reduce((sum, item) => sum + (item.qty * getCartUnitPrice(item)), 0);
      const currency = restaurantData.currency || '$';
      const formattedSubtotal = formatMenuPrice(subtotal);
      // Pedido sin costo: la barra muestra solo "Ver Pedido →", sin ($0).
      const barIsFree = isFreePriceMod(subtotal);

      const bar = document.getElementById('floatingCart');
      // Vitrina: la barra nunca aparece (no hay nada que pedir).
      if (!areMenuOrdersEnabled()) {
        bar.classList.remove('active');
        return;
      }
      if (totalCount > 0) {
        bar.classList.add('active');
        document.getElementById('cartCountBadge').innerHTML = `<span class="cart-bar-emoji" aria-hidden="true">🛒</span> ${totalCount} ${totalCount === 1 ? 'ítem' : 'ítems'}`;
        const badge = document.getElementById('cartTotalBadge');
        if (barIsFree) {
          badge.textContent = '';
          badge.parentElement.innerHTML = 'Ver Pedido →';
        } else {
          badge.parentElement.innerHTML = `Ver Pedido (<span id="cartTotalBadge">${formattedSubtotal}</span>) →`;
        }
      } else {
        bar.classList.remove('active');
      }

      // Región viva para lectores de pantalla: la barra ahora es un botón
      // (focusable), así que los cambios de cantidad se anuncian aparte.
      const live = document.getElementById('cartLiveAnnounce');
      if (live && totalCount !== lastAnnouncedCartCount) {
        live.textContent = totalCount > 0
          ? `Carrito actualizado: ${totalCount} ${totalCount === 1 ? 'ítem' : 'ítems'}${barIsFree ? '' : `, subtotal ${formattedSubtotal}`}.`
          : 'Carrito vacío.';
        lastAnnouncedCartCount = totalCount;
      }
    }

    function openCartModal() {
      if (!areMenuOrdersEnabled()) return; // vitrina: sin carrito
      document.getElementById('cartModal').classList.add('active');
      populateDeliveryZones();
      renderCartModalList();
    }

    function closeCartModal() {
      document.getElementById('cartModal').classList.remove('active');
    }

    function renderCartModalList() {
      const list = document.getElementById('cartItemsList');
      const currency = restaurantData.currency || '$';
      const items = Object.values(cart);
      const isGroup = Boolean(window.groupCartManagerInstance && window.groupCartManagerInstance.isGroupActive());

      const btnConsolidate = document.getElementById('btnToggleGroupConsolidated');
      if (btnConsolidate) {
        btnConsolidate.style.display = (isGroup && items.length > 0) ? 'flex' : 'none';
      }

      if (!items.length) {
        list.innerHTML = '<p style="color:var(--chalk-dim); text-align:center; padding:16px;">El pedido está vacío.</p>';
        updateTotals();
        return;
      }

      let html = '';
      Object.entries(cart).forEach(([cartItemId, item]) => {
        const canEdit = !isGroup || window.groupCartManagerInstance.canEditItem(item);
        const orderedBy = item.orderedBy;
        const currentUserName = window.groupCartManagerInstance?.userName;
        const isOwn = isGroup && orderedBy && currentUserName &&
                      orderedBy.toLowerCase() === currentUserName.toLowerCase();

        const orderedByBadge = orderedBy ? `
          <div style="margin-bottom:3px;">
            <span class="cart-item-ordered-by ${isOwn ? 'is-own' : ''}">
              👤 ${escapeHtml(orderedBy)} ${isOwn ? '(Tú)' : ''}
            </span>
          </div>
        ` : '';

        // Atribución de nombre solicitada: "Juan: Hamburguesa Criolla"
        const displayTitle = orderedBy ? `${escapeHtml(orderedBy)}: ${escapeHtml(item.dish.name)}` : escapeHtml(item.dish.name);

        const itemDesc = item.dish.description ? `<div style="font-size:0.75rem; color:var(--chalk-dim); margin-top:2px;">${escapeHtml(item.dish.description)}</div>` : '';
        const itemNote = item.note ? `<div class="cart-item-note">Nota: ${escapeHtml(item.note)}</div>` : '';
        const optionSummary = getCartOptionSummary(item);
        const itemOptions = optionSummary ? `<div class="cart-item-options">${escapeHtml(optionSummary)}</div>` : '';
        const unitPrice = getCartUnitPrice(item);
        // Ítem sin costo: se muestra cantidad sin cifras (ni unitario ni total).
        const itemIsFree = isFreePriceMod(unitPrice);
        const formattedPrice = itemIsFree ? '' : formatMenuPrice(unitPrice);
        const formattedLineTotal = itemIsFree ? '' : formatMenuPrice(unitPrice * item.qty);
        const priceLineHtml = itemIsFree
          ? `<div class="cart-item-price">x ${item.qty}</div>`
          : `<div class="cart-item-price">${formattedPrice} x ${item.qty} = ${formattedLineTotal}</div>`;

        const editNoteBtn = canEdit ? `
          <button type="button" class="cart-note-edit" data-cart-id="${escapeHtml(cartItemId)}" data-js-click="editCartItemNote|this.dataset.cartId">${item.note ? 'Editar nota' : 'Agregar nota'}</button>
        ` : `<span style="font-size:0.72rem; color:var(--chalk-dim); font-style:italic;">🔒 Pedido por ${escapeHtml(orderedBy || 'otro comensal')}</span>`;

        const disabledAttr = canEdit ? '' : `disabled title="Solo ${escapeHtml(orderedBy || 'quien lo pidió')} puede modificar este plato"`;

        html += `
          <div class="cart-item">
            <div style="flex:1; min-width:0;">
              ${orderedByBadge}
              <div class="cart-item-title">${displayTitle}</div>
              ${itemDesc}
              ${itemOptions}
              ${itemNote}
              ${priceLineHtml}
              ${editNoteBtn}
            </div>
            <div class="cart-qty-ctrl">
              <button class="btn-qty" ${disabledAttr} data-cart-id="${escapeHtml(cartItemId)}" data-js-click="changeCartQty|this.dataset.cartId|-1" aria-label="Quitar una unidad">-</button>
              <span style="font-family:var(--font-mono);">${item.qty}</span>
              <button class="btn-qty" ${disabledAttr} data-cart-id="${escapeHtml(cartItemId)}" data-js-click="changeCartQty|this.dataset.cartId|1" aria-label="Agregar una unidad">+</button>
            </div>
          </div>
        `;
      });
      list.innerHTML = html;
      updateTotals();
      renderUpsellSuggestions();
      renderCrossSellSection();
    }

    function populateDeliveryZones() {
      const select = document.getElementById('deliveryZoneSelect');
      const zones = (restaurantData && restaurantData.deliveryZones) || [];
      const currency = restaurantData.currency || '$';

      select.innerHTML = '<option value="0" data-fee="0">Selecciona zona de entrega...</option>';
      zones.forEach(z => {
        const opt = document.createElement('option');
        opt.value = z.name;
        opt.dataset.fee = z.fee;
        opt.textContent = `${z.name} (${currency} ${z.fee})`;
        select.appendChild(opt);
      });
    }

    function handleOrderModeChange() {
      const mode = document.getElementById('orderMode').value;
      const tableField = document.getElementById('tableField');
      const deliveryField = document.getElementById('deliveryZoneField');

      if (mode === 'LOCAL') {
        tableField.style.display = 'block';
        deliveryField.style.display = 'none';
        deliveryFee = 0;
      } else if (mode === 'DELIVERY') {
        tableField.style.display = 'none';
        deliveryField.style.display = 'block';
        updateDeliveryFee();
      } else { // TAKEAWAY
        tableField.style.display = 'none';
        deliveryField.style.display = 'none';
        deliveryFee = 0;
      }
      updateTableServiceUI();
      updatePickupScheduleBox();
      updateTotals();
    }

    // ── Takeaway Programado (73ª suite) ─────────────────────────────────────
    // El comensal elige en el checkout entre "lo antes posible" o una franja
    // de la grilla del local (pre-orders con el local cerrado). El flag viaja
    // en quote y alta; el backend SIEMPRE re-verifica — el valor del client
    // nunca es la autoridad.
    let pickupScheduleMode = 'now';
    let pickupScheduledFor = '';
    function getPickupScheduledFor() { return pickupScheduledFor; }

    function updatePickupScheduleBox() {
      const box = document.getElementById('pickupScheduleBox');
      if (!box) return;
      const modeEl = document.getElementById('orderMode');
      const checkoutMode = (modeEl && modeEl.value) || 'LOCAL';
      const slots = (restaurantData && restaurantData.pickupSlots) || [];
      const allowed = Boolean(restaurantData && restaurantData.allowPreOrders === true && slots.length);
      if (!allowed || checkoutMode !== 'TAKEAWAY') {
        box.style.display = 'none';
        pickupScheduleMode = 'now';
        pickupScheduledFor = '';
        return;
      }
      box.style.display = 'block';
      renderPickupSlotGrid(slots);
      syncPickupScheduleUi();
    }

    function renderPickupSlotGrid(slots) {
      const grid = document.getElementById('pickupSlotGrid');
      if (!grid) return;
      grid.innerHTML = '';
      (slots || []).forEach((slot) => {
        const iso = String(slot.scheduledFor || '');
        if (!iso) return;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'pickup-slot-pill';
        btn.dataset.scheduledFor = iso;
        btn.setAttribute('data-js-click', 'setPickupSlot|' + iso);
        btn.setAttribute('aria-pressed', pickupScheduledFor === iso ? 'true' : 'false');
        btn.textContent = (slot.dayKey === 'mañana' ? 'Mañana ' : 'Hoy ') + String(slot.time || '');
        grid.appendChild(btn);
      });
    }

    function syncPickupScheduleUi() {
      const pillNow = document.getElementById('pickupModeNow');
      const pillScheduled = document.getElementById('pickupModeScheduled');
      const grid = document.getElementById('pickupSlotGrid');
      const verdict = document.getElementById('pickupScheduleVerdict');
      if (pillNow) pillNow.setAttribute('aria-pressed', pickupScheduleMode === 'now' ? 'true' : 'false');
      if (pillScheduled) pillScheduled.setAttribute('aria-pressed', pickupScheduleMode === 'scheduled' ? 'true' : 'false');
      if (grid) grid.style.display = pickupScheduleMode === 'scheduled' ? 'flex' : 'none';
      if (verdict) {
        // El label sale de la franja que YA calculó el server en el huso del
        // LOCAL (`dayKey`/`time`), no del offset del navegador: un comensal con
        // el teléfono en otro huso veía "hoy 23:30" para un retiro de las 20:30.
        const slots = (restaurantData && restaurantData.pickupSlots) || [];
        const slot = getPickupScheduledFor()
          ? slots.find((s) => String((s && s.scheduledFor) || '') === pickupScheduledFor)
          : null;
        const label = slot ? `${slot.dayKey} ${slot.time} hs` : '';
        verdict.textContent = pickupScheduleMode === 'scheduled' && label
          ? `⏰ ${label}`
          : 'Inmediato';
      }
    }

    function setPickupMode(mode) {
      pickupScheduleMode = mode === 'scheduled' ? 'scheduled' : 'now';
      // Volver a "Lo antes posible" LIMPIA la franja elegida: si quedara el
      // ISO viejo, el checkout enviaría un pedido programado que el comensal
      // ya no quiere (el server lo aceptaría como válido).
      if (pickupScheduleMode !== 'scheduled') pickupScheduledFor = '';
      syncPickupScheduleUi();
    }

    function setPickupSlot(iso) {
      pickupScheduledFor = String(iso || '');
      syncPickupScheduleUi();
    }

    function updateDeliveryFee() {
      const select = document.getElementById('deliveryZoneSelect');
      const selectedOpt = select.options[select.selectedIndex];
      deliveryFee = selectedOpt ? parseFloat(selectedOpt.dataset.fee || 0) : 0;
      updateTotals();
    }

    // Club ScanGo: teléfono del comensal = identidad de fidelización.
    // Se persiste en localStorage para que el mismo teléfono acumule puntos
    // en este local y en toda la red cross-restaurant.
    function getCustomerPhone() {
      const el = document.getElementById('orderCustomerPhone');
      const typed = (el && el.value.trim()) || '';
      const phone = typed || localStorage.getItem('scango_loyalty_phone') || '';
      if (typed) localStorage.setItem('scango_loyalty_phone', typed);
      return phone;
    }

    function storeLoyaltyPhone(value) {
      const v = String(value || '').trim();
      if (!v) return;
      localStorage.setItem('scango_loyalty_phone', v);
      // Si ya tiene push activado, re-suscribir con el teléfono para que el
      // aviso de estado de su pedido le llegue dirigido a él.
      const mod = window.menuModalsModule;
      if (mod && typeof mod.syncPushCustomerPhone === 'function') {
        mod.syncPushCustomerPhone(v).catch(() => {});
      }
    }

    // ── Seguimiento del pedido + nudges ────────────────────────────────────
    // Extraído a orderTracking.js (módulo; menu.js conserva wrappers del mismo
    // nombre). Ver menuSnapshot() + wrappers junto a notifyMenuReady.

    // (render + polling + modales + init: ver orderTracking.js)

    // Cupón del comensal (F8-v2). Los cupones del dueño (customCoupons) se
    // resuelven al instante en local; un código que NO está ahí puede ser un
    // cupón de recupero VOL-XXXXXXXX (privado por diseño: nunca viaja en el
    // payload del menú), así que se pregunta al servidor —que es la autoridad—
    // y se muestra el veredicto honesto (vencido / ya usado / de otro teléfono).
    // Antes un código de recupero se rechazaba acá mismo y era IMPOSIBLE canjearlo.
    async function applyCoupon() {
      const input = document.getElementById('inputCouponCode');
      const code = (input.value || '').trim().toUpperCase();
      const msg = document.getElementById('couponMsg');
      const setMsg = (text, color) => {
        if (!msg) return;
        msg.textContent = text;
        msg.style.color = color || '';
      };

      if (!code) {
        appliedCoupon = null;
        setMsg('');
        updateTotals();
        return;
      }

      // 1) Catálogo público del dueño (instantáneo, sin red).
      const coupons = (restaurantData && Array.isArray(restaurantData.customCoupons)) ? restaurantData.customCoupons : [];
      const local = coupons.find(c => String(c.code || '').toUpperCase() === code);
      if (local && (local.type === 'percent' || local.type === 'free_delivery')) {
        const value = local.type === 'percent' ? Math.min(100, Number(local.value) || 0) : 0;
        appliedCoupon = {
          code: local.code,
          type: local.type,
          value,
          label: local.label || (local.type === 'percent' ? `${value}% OFF` : 'Envío Gratis')
        };
        setMsg(`✓ ${appliedCoupon.label} aplicado`, '#68D391');
        updateTotals();
        return;
      }

      // 2) Servidor: cupones de recupero + veredicto honesto. Si la red falla,
      //    se deja el código SIN aplicar y se avisa (nunca un falso "aplicado").
      const modeEl = document.getElementById('orderMode');
      const orderMode = (modeEl && modeEl.value) || 'LOCAL';
      setMsg('Verificando cupón…', '');
      try {
        const res = await fetch('/api/orders/coupon/validate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            restaurantId: restaurantData.id,
            code,
            phone: getCustomerPhone(),
            orderMode
          })
        });
        const body = await res.json().catch(() => ({}));
        const data = body && body.data ? body.data : null;
        if (res.ok && data && data.valid && data.coupon) {
          appliedCoupon = {
            code: data.coupon.code,
            type: data.coupon.type,
            value: Number(data.coupon.value) || 0,
            label: data.coupon.label || (data.coupon.type === 'free_delivery' ? 'Envío Gratis' : 'Cupón')
          };
          setMsg(`✓ ${appliedCoupon.label} aplicado`, '#68D391');
        } else {
          appliedCoupon = null;
          setMsg(`✕ ${(data && data.message) || 'Cupón inválido o no disponible'}`, '#FEB2B2');
        }
      } catch (e) {
        appliedCoupon = null;
        setMsg('✕ No pudimos verificar el cupón. Reintentá.', '#FEB2B2');
      }
      updateTotals();
    }

    // F7 "El Tiempo Real": el checkout informa cuánto tardan REALMENTE los
    // pedidos de este local. F7-v2: la modalidad del carrito manda cuando
    // tiene evidencia propia (≥20 entregados de ESE tipo); si no, el número
    // del local completo. Es una afirmación con evidencia (pedidos entregados
    // de los últimos 7 días, mínimo 20 muestras) que calcula el servidor; acá
    // solo se pinta. Sin estimación, la línea no existe.
    function updatePrepEstimateLine() {
      const line = document.getElementById('prepEstimateLine');
      if (!line) return;
      const modeEl = document.getElementById('orderMode');
      const mode = (modeEl && modeEl.value) || 'LOCAL';
      const estimate = resolvePrepEstimateForModeMod(
        restaurantData && restaurantData.prepEstimate,
        restaurantData && restaurantData.prepEstimateByMode,
        mode
      );
      const label = estimate && estimate.label ? String(estimate.label) : '';
      if (!label) {
        line.style.display = 'none';
        line.textContent = '';
        return;
      }
      line.textContent = estimate.byMode
        ? `⏱ Los pedidos ${estimate.word} suelen tardar ${label}`
        : `⏱ En este local los pedidos suelen tardar ${label}`;
      line.style.display = 'block';
    }

    function updateTotals() {
      const currency = restaurantData.currency || '$';
      const subtotal = Object.values(cart).reduce((sum, item) => sum + (item.qty * getCartUnitPrice(item)), 0);
      const mode = document.getElementById('orderMode').value;

      const formatP = formatMenuPrice;

      document.getElementById('summarySubtotal').textContent = formatTotalOrFree(subtotal);
      const deliveryRow = document.getElementById('summaryDeliveryRow');
      const discountRow = document.getElementById('summaryDiscountRow');

      let currentDelivery = (mode === 'DELIVERY' ? deliveryFee : 0);
      discountAmount = 0;

      if (appliedCoupon) {
        if (appliedCoupon.type === 'percent') {
          discountAmount = Math.round(subtotal * (appliedCoupon.value / 100));
        } else if (appliedCoupon.type === 'free_delivery' && mode === 'DELIVERY') {
          discountAmount = currentDelivery;
        }
      }

      if (discountAmount > 0) {
        discountRow.style.display = 'flex';
        document.getElementById('summaryDiscount').textContent = `-${formatP(discountAmount)} (${appliedCoupon.label})`;
      } else {
        discountRow.style.display = 'none';
      }

      if (mode === 'DELIVERY' && deliveryFee > 0) {
        deliveryRow.style.display = 'flex';
        document.getElementById('summaryDeliveryFee').textContent = `${formatP(deliveryFee)}`;
      } else {
        deliveryRow.style.display = 'none';
      }

      // Propina opcional: 100% decisión del comensal. Base = subtotal de platos.
      const tipAmount = computeTipAmountMod(subtotal, tipPercent, tipCustom);
      const tipRow = document.getElementById('summaryTipRow');
      if (tipRow) {
        if (tipAmount > 0) {
          tipRow.style.display = 'flex';
          const tipEl = document.getElementById('summaryTip');
          if (tipEl) tipEl.textContent = formatP(tipAmount);
        } else {
          tipRow.style.display = 'none';
        }
      }
      const tipDisplay = document.getElementById('tipAmountDisplay');
      if (tipDisplay) tipDisplay.textContent = formatP(tipAmount);
      highlightTipPills();

      const total = Math.max(0, subtotal + currentDelivery - discountAmount) + tipAmount;
      document.getElementById('summaryTotal').textContent = formatTotalOrFree(total);
      updatePrepEstimateLine();
      updateSplitCalculation();
    }

    function highlightTipPills() {
      // El color vive en CSS (.tip-pill / .is-tip-active): acá solo se marca
      // la activa. En temas de papel claro la tinta hereda el modo del tema.
      document.querySelectorAll('[data-tip-pill]').forEach(pill => {
        const isActive = tipCustom === null && String(pill.getAttribute('data-tip-pill')) === String(tipPercent);
        pill.classList.toggle('is-tip-active', isActive);
      });
    }

    function setTipPercent(percent) {
      tipPercent = Number(percent) || 0;
      tipCustom = null;
      const customInput = document.getElementById('tipCustomInput');
      if (customInput) customInput.value = '';
      updateTotals();
    }

    function setTipCustom(value) {
      if (value === '' || value === null || value === undefined) {
        tipCustom = null;
      } else {
        tipCustom = Number(value);
        tipPercent = 0;
      }
      updateTotals();
    }

    function updateSplitCalculation() {
      const splitBox = document.getElementById('billSplitterSection');
      if (!splitBox || splitBox.style.display === 'none') return;

      const currency = restaurantData.currency || '$';
      const countInput = document.getElementById('splitCountInput');
      const count = parseInt(countInput ? countInput.value : 2) || 1;
      const subtotal = Object.values(cart).reduce((sum, item) => sum + (item.qty * getCartUnitPrice(item)), 0);
      const mode = document.getElementById('orderMode').value;
      const currentDelivery = (mode === 'DELIVERY' ? deliveryFee : 0);
      // La propina también se reparte entre los comensales.
      const total = Math.max(0, subtotal + currentDelivery - discountAmount) + computeTipAmountMod(subtotal, tipPercent, tipCustom);

      const perPerson = Math.ceil(total / Math.max(1, count));
      const display = document.getElementById('splitPerPersonDisplay');
      if (display) {
        display.textContent = `${currency} ${perPerson} c/u (${count} personas)`;
      }
    }

    /**
     * ¿El local acepta pedidos AHORA según su franja horaria?
     * Delegación a la regla pura compartida (public/js/menu/openStatus.js,
     * mismo espejo del backend): `utcOffsetMinutes` = offset del dispositivo
     * contra UTC (-new Date().getTimezoneOffset()), así la hora local del
     * local se recalcula con getUTC* (independiente del huso del server).
     */
    function isRestaurantOpenNow() {
      return isRestaurantOpenNowMod(restaurantData, -new Date().getTimezoneOffset());
    }

    // Helado a medida (armador): el servidor recomputa el total contra la
    // config del dueño (tamaños/toppings/recargos); el cliente solo declara
    // qué armó — nunca el precio. Sin esto, /quote respondía DISH_NOT_FOUND
    // al id sintético `icecream_*` y el pedido se bloqueaba.
    function toOrderItemPayload(item) {
      const payload = {
        dishId: item.dish.id,
        quantity: item.qty,
        note: item.note || '',
        orderedBy: item.orderedBy || '',
        orderedById: item.orderedById || '',
        choices: item.choices || []
      };
      const custom = item.dish && item.dish.customOptions;
      if (item.dish && item.dish.isCustomIceCream && custom) {
        payload.customIceCream = {
          containerId: String((custom.container && custom.container.id) || ''),
          flavorIds: Object.keys(custom.flavors || {}),
          toppingIds: Object.keys(custom.toppings || [])
        };
      }
      return payload;
    }
    async function submitWhatsAppOrder() {
      return submitWhatsAppOrderMod(menuSnapshot());
    }

    // =========================================================================
    // EL MOZO VIRTUAL: MOTOR HEURÍSTICO CONTEXTUAL AVANZADO Y 100% OPCIONAL
    // =========================================================================

    /**
     * Preferencia de usuario persistida en localStorage para El Mozo Virtual
     */
    function isMozoVirtualEnabled() {
      return isMozoVirtualEnabledMod();
    }

    function handleMozoVirtualToggle(checked) {
      handleMozoVirtualToggleMod(checked, renderUpsellSuggestions);
    }

    // Mozo Virtual + cross-selling: lógica en menu/cartUpsell.js con snapshot
    // explícito; acá quedan wrappers del mismo nombre (binder window, tests
    // de presencia y handleMozoVirtualToggle intactos).
    function analyzeCartContextForUpsell() { return analyzeCartContextForUpsellMod(menuSnapshot()); }
    function getUpsellCandidates() { return getUpsellCandidatesMod(menuSnapshot()); }
    function renderUpsellSuggestions() { return renderUpsellSuggestionsMod(menuSnapshot()); }
    function quickAddUpsellItem(dishId, btnEl) { return quickAddUpsellItemMod(menuSnapshot(), dishId, btnEl); }
    function detectCrossSellOpportunity(cartItems) { return detectCrossSellOpportunityMod(cartItems, restaurantData); }
    function renderCrossSellSection() { return renderCrossSellSectionMod(menuSnapshot()); }

    // =========================================================================
    // MERCADO PAGO CHECKOUT PRO: PAYMENT METHOD HANDLER
    // =========================================================================

    function handleOrderPaymentChange() {
      const select = document.getElementById('orderPayment');
      const payment = select ? select.value : '';
      const externalBox = document.getElementById('externalPaymentBox');
      const btnExternal = document.getElementById('btnExternalPay');

      // El cobro online es SOLO una posibilidad: requiere el permiso del dueño
      // y que exista con qué cobrar (link propio o Checkout Pro configurado).
      const wantsOnline = payment.includes('Mercado Pago');
      const hasOwnLink = Boolean(restaurantData.paymentLink && restaurantData.paymentLink.trim());
      const canPayOnline = restaurantData.allowOnlinePayment === true &&
        (hasOwnLink || restaurantData.onlinePaymentReady === true);

      if (wantsOnline && canPayOnline) {
        if (externalBox) externalBox.style.display = 'block';
        if (btnExternal) {
          const label = btnExternal.querySelector('span');
          if (label) label.textContent = hasOwnLink ? '💳 Pagar Ahora Online (Link de Pago)' : '💳 Generar Link de Pago Online';
        }
      } else if (externalBox) {
        externalBox.style.display = 'none';
        // Eligió MP pero el local no tiene con qué cobrar: se avisa y se
        // vuelve a Efectivo en vez de dejar un box invisible y confuso.
        if (wantsOnline && restaurantData.allowOnlinePayment === true) {
          if (select) select.value = 'Efectivo';
          showToast('El pago online aún no está disponible en este local. Podés pagar al recibir.');
        }
      }
    }

    /**
     * Botón del box de pago online. Si el local cargó un link propio, lo abre;
     * si no, genera una preferencia de Checkout Pro real por este pedido (el
     * endpoint está gateado por el permiso del dueño).
     */
    function handleExternalPayClick(ev) {
      if (ev && typeof ev.preventDefault === 'function') ev.preventDefault();
      if (restaurantData.paymentLink && restaurantData.paymentLink.trim()) {
        window.open(restaurantData.paymentLink.trim(), '_blank', 'noopener');
        return;
      }
      startOnlinePayment();
    }

    async function startOnlinePayment() {
      const items = Object.values(cart);
      if (!items.length) return;
      // Igual que el checkout: con el local cerrado no se cobra online.
      if (!isRestaurantOpenNow()) {
        alert(restaurantData.forceClosed === true
          ? 'El local está cerrado por el momento. Volvé a consultar en unos minutos.'
          : `El local está cerrado ahora (${restaurantData.scheduleActiveHours} hs). Volvé en horario de atención.`);
        return;
      }
      // Delivery sin datos: el backend lo rechaza; se avisa antes con foco.
      {
        const payMode = document.getElementById('orderMode').value;
        if (payMode === 'DELIVERY') {
          const zoneSel = document.getElementById('deliveryZoneSelect');
          const addrVal = (document.getElementById('orderAddress') || {}).value || '';
          if (!zoneSel || !zoneSel.value || zoneSel.value === '0') {
            alert('Elegí tu zona de entrega para calcular el envío.');
            if (zoneSel) zoneSel.focus();
            return;
          }
          if (!addrVal.trim()) {
            alert('Escribí tu dirección de entrega para que el pedido llegue bien.');
            const addrInput = document.getElementById('orderAddress');
            if (addrInput) addrInput.focus();
            return;
          }
        }
      }
      const btn = document.getElementById('btnExternalPay');
      if (btn) btn.style.pointerEvents = 'none';
      try {
        // Mismo total que el resumen: subtotal + envío − cupón + propina.
        // El backend recotiza y valida todo (cupón contra catálogo, fee
        // contra zonas); acá viajan los valores vigentes en pantalla.
        const mode = document.getElementById('orderMode').value;
        const subtotal = Object.values(cart).reduce((sum, item) => sum + (item.qty * getCartUnitPrice(item)), 0);
        const tipForPay = computeTipAmountMod(subtotal, tipPercent, tipCustom);
        let discountForPay = 0;
        if (appliedCoupon?.type === 'percent') {
          discountForPay = Math.round(subtotal * (appliedCoupon.value / 100) * 100) / 100;
        } else if (appliedCoupon?.type === 'free_delivery' && mode === 'DELIVERY') {
          discountForPay = deliveryFee;
        }
        const res = await fetch('/api/orders/mercadopago/preference', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            restaurantId: restaurantData.id,
            currency: restaurantData.currency || '$',
            customerName: (document.getElementById('orderCustomerName') || {}).value || 'Cliente',
            // El teléfono vincula los cupones de recupero (F8-v2): sin él, el
            // servidor no puede validar el cupón personal en la preferencia.
            customerPhone: getCustomerPhone(),
            orderMode: mode,
            deliveryAddress: mode === 'DELIVERY' ? (document.getElementById('orderAddress') || {}).value || '' : '',
            deliveryFee: mode === 'DELIVERY' ? deliveryFee : 0,
            tipAmount: tipForPay,
            coupon: appliedCoupon,
            utcOffsetMinutes: -new Date().getTimezoneOffset(),
            items: items.map(item => {
              const p = toOrderItemPayload(item);
              return {
                dishId: p.dishId,
                quantity: p.quantity,
                choices: (item.choices || []).map(choice => ({
                  groupId: choice.groupId,
                  selections: (choice.selections || []).map(selection => ({
                    optionId: selection.optionId,
                    quantity: selection.quantity
                  }))
                })),
                ...(p.customIceCream ? { customIceCream: p.customIceCream } : {})
              };
            })
          })
        });
        const body = await res.json();
        if (!res.ok || !body.data || !body.data.initPoint) {
          alert((body && body.error) || 'No se pudo generar el link de pago. Podés pagar al recibir el pedido.');
          return;
        }
        window.open(body.data.initPoint, '_blank', 'noopener');
      } catch (e) {
        alert('No se pudo generar el link de pago. Podés pagar al recibir el pedido.');
      } finally {
        if (btn) btn.style.pointerEvents = '';
      }
    }

    // =========================================================================
    // SMART GOOGLE REVIEWS & FEEDBACK FILTER
    // =========================================================================

    let selectedStarRating = 0;

    function openSmartReviewModal() {
      selectedStarRating = 0;
      openSmartReviewModalMod(restaurantData);
    }

    function closeSmartReviewModal() {
      closeSmartReviewModalMod();
      selectedStarRating = 0;
    }

    function handleStarSelect(rating) {
      selectedStarRating = rating;
      handleStarSelectMod(rating);
    }
    function showPrivateFeedbackBox() {
      showPrivateFeedbackBoxMod();
    }
    function showGoogleReviewBox() {
      showGoogleReviewBoxMod();
    }

    function handleGoogleReviewClick() {
      handleGoogleReviewClickMod(getSlug);
    }

    async function submitPrivateFeedback(e) {
      await submitPrivateFeedbackMod(e, restaurantData, getSlug);
    }

    initStarHoverMod();

    // Reservation Modal Logic
    function openReservationModal() {
      const today = new Date().toISOString().split('T')[0];
      const dateInput = document.getElementById('resDate');
      if (dateInput) {
        dateInput.min = today;
        if (!dateInput.value) dateInput.value = today;
      }
      openReservationModalMod();
    }

    function closeReservationModal() {
      closeReservationModalMod();
    }

    function submitReservation(e) {
      // ctx: captcha invisible (el server lo exige solo con TURNSTILE_SECRET)
      // + toast para avisos de la demo.
      submitReservationMod(e, restaurantData, getSlug, { getCaptchaToken, showToast });
    }

    // Wi-Fi Modal
    function openWifiModal() {
      openWifiModalMod();
    }
    function closeWifiModal() {
      closeWifiModalMod();
    }
    function copyWifiPassword() {
      copyWifiPasswordMod(restaurantData ? restaurantData.wifi : {});
    }

    // TTS Accessibility
    function stopCategoryTTS() {
      stopCategoryTTSMod();
    }

    function pauseCategoryTTS() {
      pauseCategoryTTSMod();
    }

    function resumeCategoryTTS() {
      resumeCategoryTTSMod();
    }

    function readSelectedCategoryTTS() {
      readSelectedCategoryTTSMod(selectedCategory, restaurantData ? restaurantData.categories : [], restaurantData ? restaurantData.dishes : []);
    }

    // Push Notifications Prompt & Permissions
    function initPushPrompt() {
      initPushPromptMod();
    }

    async function requestPushPermission() {
      // rol 'guest' + consentimiento explícito para promos; restaurantId obligatorio
      // para que la suscripción quede ligada al local correcto.
      await requestPushPermissionMod(
        '¡Notificaciones activadas! Te avisaremos de promos y novedades del local 🔔',
        restaurantData ? restaurantData.id : '',
        true
      );
    }

    function dismissPushPrompt() {
      dismissPushPromptMod();
    }

    // ========== NEW HEADER & MODAL FUNCTIONS ==========

    // WhatsApp Chat: Opens WhatsApp with the restaurant phone
    function openWhatsAppChat() {
      if (!restaurantData || !restaurantData.phone) {
        alert('Este restaurante no tiene WhatsApp configurado.');
        return;
      }
      const phone = restaurantData.phone.replace(/[^\d+]/g, '');
      window.open(`https://wa.me/${phone}`, '_blank');
    }

    // Restaurant Info Modal
    function openRestaurantInfoModal() {
      const addrEl = document.getElementById('infoAddressFullText');
      if (addrEl && restaurantData) {
        addrEl.textContent = restaurantData.address || 'Dirección no disponible';
      }
      // 🗺️ Cómo llegar: geo exacta si el dueño la cargó, sino búsqueda por
      // dirección+ciudad. Link universal de Google Maps (sin APIs pagas).
      const dirEl = document.getElementById('infoDirectionsLink');
      if (dirEl && restaurantData) {
        const lat = parseFloat(restaurantData.latitude);
        const lng = parseFloat(restaurantData.longitude);
        let dest = '';
        if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
          dest = `${lat},${lng}`;
        } else {
          const q = [restaurantData.address, restaurantData.city].filter(Boolean).join(', ').trim();
          if (q) dest = q;
        }
        if (dest) {
          dirEl.setAttribute('href', `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(dest)}`);
          dirEl.style.display = '';
        } else {
          dirEl.style.display = 'none';
        }
      }
      const dtModal = document.getElementById('infoDeliveryTimeModal');
      if (dtModal && restaurantData) {
        dtModal.textContent = restaurantData.deliveryTime || '30 - 45min.';
      }
      renderWeeklySchedule();
      openRestaurantInfoModalMod();
    }
    function closeRestaurantInfoModal() {
      closeRestaurantInfoModalMod();
    }

    // Share Restaurant URL (Web Share API with clipboard fallback)
    function shareRestaurantUrl() {
      shareRestaurantUrlMod(restaurantData ? restaurantData.name : 'Menú Digital');
    }

    // Focus Search Input (from category nav icon)
    function focusSearchInput() {
      const input = document.getElementById('searchFilter');
      if (input) {
        input.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setTimeout(() => input.focus(), 300);
      }
    }

    // Categories Menu Modal
    function openCategoriesMenuModal() {
      const listEl = document.getElementById('categoriesModalList');
      if (!listEl || !restaurantData) return;
      const dishes = restaurantData.dishes || [];
      // Solo categorías con platos (mismo criterio que los pills del menú).
      const cats = (restaurantData.categories || []).filter(c =>
        dishes.some(d => d.categoryId === c.id)
      );
      let html = `<button type="button" data-js-click="selectCategoryFromModal|ALL" style="
        display:flex; align-items:center; gap:10px; padding:12px 16px; border-radius:10px;
        border:1px solid rgba(255,255,255,0.1); background:rgba(255,255,255,0.04);
        color:#fff; font-size:0.95rem; font-weight:600; cursor:pointer; text-align:left;
        transition: background 0.2s;
      ">📋 Todos los platos</button>`;
      cats.forEach(c => {
        const icon = c.icon || '🍽️';
        const dishCount = (restaurantData.dishes || []).filter(d => d.categoryId === c.id).length;
        html += `<button type="button" data-js-click="selectCategoryFromModal|${escapeHtml(c.id)}" style="
          display:flex; align-items:center; justify-content:space-between; gap:10px;
          padding:12px 16px; border-radius:10px;
          border:1px solid rgba(255,255,255,0.1); background:rgba(255,255,255,0.04);
          color:#fff; font-size:0.95rem; font-weight:500; cursor:pointer; text-align:left;
          transition: background 0.2s;
        ">
          <span>${icon} ${escapeHtml(c.name)}</span>
          <span style="color:var(--chalk-dim); font-size:0.8rem;">${dishCount} platos</span>
        </button>`;
      });
      listEl.innerHTML = html;
      document.getElementById('categoriesListModal').classList.add('active');
    }
    function closeCategoriesMenuModal() {
      document.getElementById('categoriesListModal').classList.remove('active');
    }
    function selectCategoryFromModal(catId) {
      closeCategoriesMenuModal();
      selectCategory(catId);
      // Scroll to dishes area
      const dishesEl = document.getElementById('dishesContainer');
      if (dishesEl) {
        setTimeout(() => dishesEl.scrollIntoView({ behavior: 'smooth', block: 'start' }), 200);
      }
    }

    // Render Weekly Schedule inside Info Modal
    function renderWeeklySchedule() {
      const container = document.getElementById('weeklyScheduleList');
      if (!container || !restaurantData) return;

      const dayNames = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
      const dayNamesShort = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
      const todayIndex = new Date().getDay();

      // Check if restaurant has weekly schedule data
      const weeklySchedule = restaurantData.weeklySchedule || restaurantData.schedule;
      
      if (weeklySchedule && Array.isArray(weeklySchedule)) {
        // Use detailed weekly schedule array [{day, open, close, closed}]
        let html = '';
        weeklySchedule.forEach((entry, i) => {
          const isToday = (i === todayIndex) || (entry.day && dayNames.indexOf(entry.day) === todayIndex);
          const dayLabel = entry.day || dayNames[i] || dayNamesShort[i];
          if (entry.closed) {
            html += `<div class="schedule-day-row ${isToday ? 'today' : ''}">
              <span class="schedule-day-name">${escapeHtml(dayLabel)}</span>
              <span class="schedule-day-hours closed">Cerrado</span>
            </div>`;
          } else {
            html += `<div class="schedule-day-row ${isToday ? 'today' : ''}">
              <span class="schedule-day-name">${escapeHtml(dayLabel)}</span>
              <span class="schedule-day-hours">${escapeHtml(entry.open || '00:00')} – ${escapeHtml(entry.close || '23:59')}</span>
            </div>`;
          }
        });
        container.innerHTML = html;
      } else if (restaurantData.scheduleActiveHours) {
        // Fallback: use single scheduleActiveHours string for all days
        const hours = restaurantData.scheduleActiveHours;
        let html = '';
        dayNames.forEach((day, i) => {
          const isToday = i === todayIndex;
          html += `<div class="schedule-day-row ${isToday ? 'today' : ''}">
            <span class="schedule-day-name">${day}</span>
            <span class="schedule-day-hours">${escapeHtml(hours)}</span>
          </div>`;
        });
        container.innerHTML = html;
      } else {
        container.innerHTML = '<p style="color:var(--chalk-dim); font-size:0.85rem; padding:8px 0;">Horarios no disponibles.</p>';
      }
    }

    // ========== CLUB SCANGO (Fidelización Dual) ==========

    // Muestra/oculta el banner y el campo de teléfono según la config del local,
    // y precarga el saldo del comensal que ya se identificó.
    function initLoyalty() {
      const rest = restaurantData || null;
      if (!rest) return;
      const enabled = rest.allowLoyaltyPoints === true;

      const banner = document.getElementById('loyaltyTopBanner');
      if (banner) banner.style.display = enabled ? 'flex' : 'none';

      const phoneGroup = document.getElementById('loyaltyPhoneGroup');
      if (phoneGroup) phoneGroup.style.display = enabled ? 'block' : 'none';

      const storedPhone = localStorage.getItem('scango_loyalty_phone');
      if (enabled && storedPhone && rest.id) {
        fetch('/api/loyalty/me', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ phone: storedPhone, restaurantId: rest.id })
        })
          .then(r => r.json())
          .then(body => {
            if (body && body.data && body.data.customer && body.data.account) {
              const titleEl = document.querySelector('#loyaltyTopBanner .loyalty-banner-title');
              const bannerEl = document.getElementById('loyaltyTopBanner');
              if (titleEl && bannerEl && bannerEl.style.display !== 'none') {
                const customer = body.data.customer;
                const account = body.data.account;
                const globalTier = customer.levelId || 'bronce';
                const globalTierLabels = {
                  bronce: 'Bronce',
                  plata: 'Plata',
                  oro: 'Oro',
                  platino: 'Platino'
                };
                const globalTierLabel = globalTierLabels[globalTier] || globalTier;
                const localLevelLabel = account.levelId === 'frecuente' ? 'Cliente Frecuente' : 'Bronce';
                titleEl.innerHTML = `⭐ ${account.points} pts · ${localLevelLabel} <span class="loyalty-global-tier" style="margin-left:8px; padding:2px 6px; background:var(--accent-gold, #fbbf24); color:#111; border-radius:4px; font-size:10px; font-weight:700;">${globalTierLabel}</span>`;
              }

              // QW1: Update Floating Loyalty FAB
              const fab = document.getElementById('floatingLoyaltyFab');
              if (fab) {
                fab.style.display = 'flex';
                const account = body.data.account;
                const customer = body.data.customer;
                const globalTier = customer.levelId || 'bronce';
                const globalTierLabels = { bronce: 'Bronce', plata: 'Plata', oro: 'Oro', platino: 'Platino' };
                const globalTierLabel = globalTierLabels[globalTier] || globalTier;
                const badge = document.getElementById('floatingLoyaltyBadge');
                if (badge) {
                  badge.textContent = `${account.points} pts`;
                  badge.style.display = 'flex';
                }
                fab.classList.add('expanded');
                fab.setAttribute('aria-label', `Mi Club: ${account.points} pts · ${globalTierLabel}`);
              }
            }
          })
          .catch(() => {});
      }

      // QW1: Show FAB if loyalty enabled (even before customer identifies)
      const fab = document.getElementById('floatingLoyaltyFab');
      if (fab && enabled) {
        fab.style.display = 'flex';
      }
    }

    function openLoyaltyModal() {
      const rest = restaurantData || {};
      if (rest.allowLoyaltyPoints === false) return;
      if (typeof window.LoyaltyRewardsModal !== 'function') {
        alert('⭐ El Club Puntos no está disponible en este momento.');
        return;
      }
      new window.LoyaltyRewardsModal({
        restaurantId: rest.id || '',
        restaurantName: rest.name || 'ScanGo',
        restaurantPhone: rest.phone || '',
        phone: getCustomerPhone(),
        config: (rest.loyaltyConfig || {}),
        allowLoyaltyPoints: rest.allowLoyaltyPoints !== false
      }).open();
    }

    // Expose all interactive functions to window for HTML inline event handlers
    Object.assign(window, {
      loadMenu,
      selectCategory,
      toggleCategory,
      toggleStoriesMode: toggleStoriesModeMod,
      selectCategoryFromModal,
      openCategoriesMenuModal,
      closeCategoriesMenuModal,
      filterDishes,
      clearSearchFilter,
      focusSearchInput,
      selectDietFilter,
      openDishNoteModal,
      closeDishNoteModal,
      confirmDishNote,
      addToCart,
      removeFromCart,
      openCartModal,
      closeCartModal,
      handleOrderModeChange,
      setPickupMode,
      setPickupSlot,
      handleOrderPaymentChange,
      handleExternalPayClick,
      startOnlinePayment,
      updateDeliveryFee,
      applyCoupon,
      setTipPercent,
      setTipCustom,
      storeLoyaltyPhone,
      updateSplitCalculation,
      submitWhatsAppOrder,
      openSmartReviewModal,
      closeSmartReviewModal,
      handleStarSelect,
      showPrivateFeedbackBox,
      showGoogleReviewBox,
      handleGoogleReviewClick,
      submitPrivateFeedback,
      openReservationModal,
      closeReservationModal,
      submitReservation,
      openWifiModal,
      closeWifiModal,
      copyWifiPassword,
      stopCategoryTTS,
      pauseCategoryTTS,
      resumeCategoryTTS,
      readSelectedCategoryTTS,
      initPushPrompt,
      requestPushPermission,
      dismissPushPrompt,
      openWhatsAppChat,
      openRestaurantInfoModal,
      closeRestaurantInfoModal,
      shareRestaurantUrl,
      openLoyaltyModal,
      initLoyalty,
      openOrderTracking,
      closeOrderTracking,
      refreshOrderTracking,
      openReviewNudge,
      reorderLastOrder,
      selectTrackedOrder,
      forgetOrderTracking,
      reopenOrderWhatsApp,
      openWaiterModal,
      closeWaiterModal,
      sendWaiterCall,
      toggleDemoThemeBar,
      setDemoTheme,
      setDemoMorph,
      setDemoNeon,
      setDemoNeonHex,
      updateTableServiceUI,
      updateFabVisibility,
      applyFilterBarMode,
      areMenuOrdersEnabled,
      isMozoVirtualEnabled,
      handleMozoVirtualToggle,
      quickAddUpsellItem,
      renderUpsellSuggestions,
      // Inline handlers generados por JS (carrito y modificadores):
      changeCartQty,
      editCartItemNote,
      adjustChoiceQuantity,
      updateModifierSplitTotals,
      // Contratos que consume menu-modules.js vía window:
      renderDishes,
      updateCartUI,
      updateTotals
    });

    // Al volver a la pestaña, refrescar el estado del pedido si la vista está abierta.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') return;
      const modal = document.getElementById('orderTrackingModal');
      if (modal && modal.classList.contains('active')) refreshOrderTracking();
    });

    // Init
    if (typeof document !== 'undefined' && document.readyState === 'loading') {
      window.addEventListener('DOMContentLoaded', () => {
        bindFabVisibility();
        loadMenu().then(initLoyalty).then(initOrderTracking);
        initPushPrompt();
        initModalA11y();
        initGlobalModalDismissMod();
      });
    } else {
      bindFabVisibility();
      loadMenu().then(initLoyalty).then(initOrderTracking);
      initPushPrompt();
      initModalA11y();
      initGlobalModalDismissMod();
    }
