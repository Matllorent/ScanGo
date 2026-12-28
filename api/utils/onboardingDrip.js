/**
 * api/utils/onboardingDrip.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Secuencia de emails de "puesta en marcha" (onboarding drip) para el dueño.
 *
 * Después del alta, el dueño recibe una serie de emails espaciados en el
 * tiempo que lo guían para completar su carta y convertir a plan pago:
 *
 *   Día 0 (inmediato):   Bienvenida — cuenta creada, 7 días de prueba
 *   Día 1:               Completar perfil (logo, portada, WhatsApp)
 *   Día 3:               Cargar primeros platos (mínimo 3)
 *   Día 7:               Publicar carta y empezar a recibir pedidos
 *
 * Cada paso tiene una condición: si el restaurante ya cumplió el objetivo
 * (p.ej. ya tiene logo), el paso se salta. El dedup se hace por tipo de email
 * (ver api/utils/emailDedup.js), así que un paso nunca se envía dos veces.
 *
 * Módulo PURO: cero I/O, sin require de routes/middleware/db/billing.
 * El reloj es inyectable para tests deterministas.
 *
 * @module onboardingDrip
 */

const { welcome, onboardingDay1, onboardingDay3, onboardingDay7 } = require('../services/emailTemplates');

// ── Umbrales de días tras el registro ────────────────────────────────────────
const DAY_WELCOME = 0;   // inmediato
const DAY_PROFILE = 1;   // día 1: completar perfil
const DAY_DISHES  = 3;   // día 3: cargar platos
const DAY_PUBLISH = 7;   // día 7: publicar carta

const DISHES_MIN_FOR_PUBLISH = 3;

/** Un plato "tiene foto" si trae cualquiera de los campos de imagen soportados. */
function dishHasPhoto(dish) {
  return Boolean(dish && (dish.photoUrl || dish.imageUrl || dish.image || dish.photo));
}

/** Cuenta platos del restaurante. */
function countDishes(restaurant) {
  const dishes = Array.isArray(restaurant && restaurant.dishes) ? restaurant.dishes : [];
  return dishes.length;
}

/** El paso de marca está completo si tiene logo, banner o foto de portada. */
function isBrandComplete(restaurant) {
  return Boolean(restaurant && (restaurant.logoUrl || restaurant.bannerUrl
    || (restaurant.coverPage && restaurant.coverPage.coverImage)
    || (restaurant.profile && restaurant.profile.coverPage && restaurant.profile.coverPage.coverImage)));
}

/** El paso de platos está completo si tiene al menos DISHES_MIN_FOR_PUBLISH platos. */
function hasEnoughDishes(restaurant) {
  return countDishes(restaurant) >= DISHES_MIN_FOR_PUBLISH;
}

/** Secuencia de pasos del drip de onboarding. Ordenada por daysAfter. */
const ONBOARDING_DRIP_STEPS = Object.freeze([
  {
    id: 'welcome',
    daysAfter: DAY_WELCOME,
    type: 'onboarding_welcome',
    template: 'welcome',
    condition: () => true, // siempre aplica (día 0)
    label: 'Bienvenida'
  },
  {
    id: 'profile',
    daysAfter: DAY_PROFILE,
    type: 'onboarding_day1',
    template: 'onboardingDay1',
    condition: (restaurant) => !isBrandComplete(restaurant),
    label: 'Completar perfil (día 1)'
  },
  {
    id: 'dishes',
    daysAfter: DAY_DISHES,
    type: 'onboarding_day3',
    template: 'onboardingDay3',
    condition: (restaurant) => !hasEnoughDishes(restaurant),
    label: 'Cargar platos (día 3)'
  },
  {
    id: 'publish',
    daysAfter: DAY_PUBLISH,
    type: 'onboarding_day7',
    template: 'onboardingDay7',
    condition: () => true, // siempre aplica (recordatorio de publicar)
    label: 'Publicar carta (día 7)'
  }
]);

/** Devuelve los días transcurridos desde `registeredAt` hasta `nowMs`. */
function daysSince(registeredAt, nowMs = Date.now()) {
  if (!registeredAt) return null;
  const start = new Date(registeredAt).getTime();
  if (!Number.isFinite(start)) return null;
  return Math.floor((nowMs - start) / (24 * 60 * 60 * 1000));
}

/** Verifica si un paso del drip está listo para enviar (días transcurridos >= daysAfter). */
function isDripStepDue(step, registeredAt, nowMs = Date.now()) {
  const d = daysSince(registeredAt, nowMs);
  if (d == null) return false;
  return d >= step.daysAfter;
}

/** Devuelve los pasos del drip que están pendientes de enviar para este restaurante.
 *
 * Un paso está pendiente si:
 *   1. Ya pasaron los días requeridos desde el registro (isDripStepDue), y
 *   2. Su condición se cumple (el restaurante aún no alcanzó el objetivo).
 *
 * @param {object|null} restaurant - restaurante con logoUrl/bannerUrl/dishes
 * @param {string|number|null} registeredAt - fecha de alta (ISO o ms)
 * @param {number} [nowMs] - reloj inyectable (default Date.now())
 * @returns {Array<{step, daysSinceRegistered, due}>} pasos pendientes, ordenados
 */
function getPendingDripSteps(restaurant, registeredAt, nowMs = Date.now()) {
  const d = daysSince(registeredAt, nowMs);
  if (d == null) return [];

  const pending = [];
  for (const step of ONBOARDING_DRIP_STEPS) {
    if (d < step.daysAfter) continue; // aún no llegó el día
    if (step.condition && !step.condition(restaurant)) continue; // ya cumplido
    pending.push({ step, daysSinceRegistered: d, due: true });
  }
  return pending;
}

/** Devuelve el siguiente paso a enviar (el primero pendiente en orden de días). */
function getNextDripStep(restaurant, registeredAt, nowMs = Date.now()) {
  const pending = getPendingDripSteps(restaurant, registeredAt, nowMs);
  return pending.length > 0 ? pending[0] : null;
}

/** Construye el objeto de email para un paso del drip usando el template
 *  indicado en `step.template` (o sobrescrito por `opts.template`).
 *
 * @param {object} step - paso del drip (de ONBOARDING_DRIP_STEPS)
 * @param {object} restaurant - restaurante (para nombre, slug, etc.)
 * @param {object} opts - { template?, to, studioUrl, menuUrl, unsubscribeToken }
 * @returns {object|null} { subject, html, text, from } o null si no hay template
 */
function buildDripEmail(step, restaurant, opts = {}) {
  const templateName = opts.template || step.template;
  const place = restaurant && (restaurant.name || restaurant.bizName || 'Tu restaurante');
  const studioUrl = opts.studioUrl || 'https://scango.uy/studio';
  const menuUrl = opts.menuUrl;
  const unsubscribeToken = opts.unsubscribeToken;

  const baseOpts = {
    to: opts.to,
    restaurantName: place,
    studioUrl,
    menuUrl,
    unsubscribeToken
  };

  const templateByName = {
    welcome,
    onboardingDay1,
    onboardingDay3,
    onboardingDay7
  };

  const templateFn = templateByName[templateName];
  if (!templateFn) return null;
  return templateFn(baseOpts);
}

module.exports = {
  ONBOARDING_DRIP_STEPS,
  DAY_WELCOME,
  DAY_PROFILE,
  DAY_DISHES,
  DAY_PUBLISH,
  DISHES_MIN_FOR_PUBLISH,
  daysSince,
  isDripStepDue,
  getPendingDripSteps,
  getNextDripStep,
  buildDripEmail,
  isBrandComplete,
  hasEnoughDishes,
  dishHasPhoto,
  countDishes
};
