/**
 * public/js/menu/menuState.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Snapshot único del menú público (candidato 4 de arquitectura, dic-2026).
 *
 * Antes este módulo era un store paralelo que nadie importaba: el estado
 * real siempre vivió en menu.js y cada módulo extraído recibía su propio
 * `ctx` ad-hoc de getters construido a mano en el call-site (5 sitios).
 * Ahora menu.js es el único dueño del estado vivo y este módulo es la
 * ÚNICA construcción del objeto que reciben los submódulos
 * (menuHeader, menuRender, orderSubmit, orderTracking, cartUpsell):
 *
 *   const snap = buildMenuSnapshot({ restaurantData, cart, ... });
 *   renderHeaderMod(snap);
 *
 * Contrato:
 * - Se construye POR LLAMADA a la función del módulo (nunca se cachea):
 *   los campos de datos reflejan el estado en ese instante.
 * - Los datos viajan como CAMPOS (`snap.restaurantData`), no getters:
 *   los módulos leen una vez y trabajan sobre la referencia.
 * - `cart` y `restaurantData` son referencias vivas compartidas (los
 *   módulos no mutan el snapshot; el carrito se muta vía menu.js).
 * - El snapshot y `tip` van congelados: mutar `ctx` es un bug visible.
 * - Callbacks: solo funciones puras de servicio (sin estado propio).
 * ─────────────────────────────────────────────────────────────────────────────
 */

const DATA_KEYS = [
  'restaurantData',
  'cart',
  'selectedCategory',
  'selectedDietFilter',
  'deliveryFee',
  'appliedCoupon',
  'pickupScheduledFor'
];

const CALLBACK_KEYS = [
  // tracking / nudges
  'getSlug',
  'selectCategory',
  'openReviewModal',
  'showToast',
  // header
  'renderWeddingItinerary',
  'renderGuestInvite',
  'areMenuOrdersEnabled',
  'updateTableServiceUI',
  // render de carta
  'getDishCartQuantity',
  'getDishModifierGroups',
  'sortWeatherCategories',
  'sortWeatherDishes',
  'renderDietaryFilters',
  // submit del pedido
  'isRestaurantOpenNow',
  'getCustomerPhone',
  'toOrderItemPayload',
  'getCaptchaToken',
  'saveOrderTracking',
  'showOrderTrackingFab',
  'saveReorderSnapshot',
  'trackPublicEvent',
  // mozo virtual / cross-sell
  'getActiveWeatherContext',
  'isMozoVirtualEnabled',
  'addDishToCart',
  'updateCartUI',
  'renderDishes',
  'renderCartModalList',
  'formatMenuPrice'
];

/**
 * Construye el snapshot inmutable para UNA llamada a un submódulo del menú.
 * @param {Object} values - Estado vivo (menu.js) + callbacks de servicio.
 *   Datos: restaurantData, cart, selectedCategory, selectedDietFilter,
 *   deliveryFee, appliedCoupon, tipPercent, tipCustom, pickupScheduledFor.
 * @returns {Readonly<Object>} Snapshot congelado (datos como campos).
 */
export function buildMenuSnapshot(values = {}) {
  const snap = {};
  for (const key of DATA_KEYS) snap[key] = values[key];
  for (const key of CALLBACK_KEYS) snap[key] = values[key];
  snap.tip = Object.freeze({
    percent: values.tipPercent || 0,
    custom: values.tipCustom || 0
  });
  return Object.freeze(snap);
}
