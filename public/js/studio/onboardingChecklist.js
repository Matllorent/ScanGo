/**
 * public/js/studio/onboardingChecklist.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Checklist de "puesta en marcha" del Studio (palanca de activación).
 *
 * Un local que termina su carta tiene muchas más chances de convertir a pago.
 * Este módulo convierte el estado REAL del restaurante en un checklist con
 * progreso y pasos accionables, visible arriba de las pestañas hasta que se
 * completa (o hasta que el dueño lo descarta).
 *
 * Diseño:
 *   - `computeOnboardingSteps`/`computeOnboardingProgress` son PURAS (sin DOM,
 *     sin I/O) → se testean con fixtures (tests/test-onboarding-checklist.js).
 *   - El render usa SOLO DOM API + textContent (cero innerHTML con data).
 *   - Los botones "Ir →" usan `data-js-click="onboardGoToStep|<tab>"` (binder
 *     delegado); cero atributos on*= (la CSP tiene script-src-attr 'none').
 */

const DISMISS_KEY = 'scango_onboarding_dismissed';

export const ONBOARDING_DISMISS_KEY = DISMISS_KEY;

/** Un plato "tiene foto" si trae cualquiera de los campos de imagen soportados. */
function dishHasPhoto(dish) {
  return Boolean(dish && (dish.photoUrl || dish.imageUrl || dish.image || dish.photo));
}

/** Rango de horario válido: "HH:MM-HH:MM" (misma forma que consume computeOpenStatus). */
function isValidRange(value) {
  return typeof value === 'string' && /^\s*\d{1,2}:\d{2}\s*-\s*\d{1,2}:\d{2}\s*$/.test(value);
}

/**
 * Deriva los pasos de puesta en marcha desde el estado real del restaurante.
 * Nunca lanza; un restaurante nulo/parcial simplemente devuelve pasos sin hacer.
 */
export function computeOnboardingSteps(restaurant) {
  const r = restaurant || {};
  const categories = Array.isArray(r.categories) ? r.categories : [];
  const dishes = Array.isArray(r.dishes) ? r.dishes : [];
  const phoneDigits = String(r.phone || '').replace(/\D/g, '');
  return [
    {
      id: 'brand',
      label: 'Subí tu logo o una portada',
      hint: 'Le da identidad a tu carta y a la vista previa al compartir.',
      tab: 'local',
      done: Boolean(r.logoUrl || r.bannerUrl || r.coverPage?.coverImage || r.profile?.coverPage?.coverImage)
    },
    {
      id: 'phone',
      label: 'Cargá tu WhatsApp de pedidos',
      hint: 'Ahí te llegan los pedidos y las reservas.',
      tab: 'delivery',
      done: phoneDigits.length >= 8
    },
    {
      id: 'categories',
      label: 'Creá tu primera categoría',
      hint: 'Agrupá la carta: entradas, principales, postres…',
      tab: 'dishes',
      done: categories.length >= 1
    },
    {
      id: 'dishes',
      label: 'Cargá al menos 3 platos',
      hint: 'Podés usar las plantillas o tu propia carta.',
      tab: 'dishes',
      done: dishes.length >= 3
    },
    {
      id: 'photos',
      label: 'Sumá una foto a un plato',
      hint: 'Los platos con foto se piden mucho más.',
      tab: 'dishes',
      done: dishes.some(dishHasPhoto)
    },
    {
      id: 'schedule',
      label: 'Definí tu horario de atención',
      hint: 'El menú muestra "Abierto/Cerrado" solo.',
      tab: 'local',
      done: r.scheduleEnabled === true && isValidRange(r.scheduleActiveHours)
    }
  ];
}

/**
 * Persistencia del progreso por paso: `restaurant.onboardingProgress` es un
 * objeto `{ stepId: { done: boolean, doneAt: number } }`. Sobrevive recargas
 * y se guarda vía `/api/studio/save` (no es campo privilegiado).
 * @param {object} restaurant
 * @returns {Record<string, {done: boolean, doneAt: number}>}
 */
export function getOnboardingProgressMap(restaurant) {
  const r = restaurant || {};
  const p = r.onboardingProgress;
  if (p && typeof p === 'object' && !Array.isArray(p)) return p;
  return {};
}

/**
 * Marca un paso como hecho (o lo deshace). Devuelve un NUEVO objeto de progreso
 * sin mutar el original (puro). `nowMs` es el reloj inyectable.
 * @param {object} progressMap
 * @param {string} stepId
 * @param {boolean} done
 * @param {number} nowMs
 * @returns {object} nuevo mapa de progreso
 */
export function setOnboardingStepDone(progressMap, stepId, done, nowMs = Date.now()) {
  const next = { ...progressMap };
  if (done) {
    next[stepId] = { done: true, doneAt: nowMs };
  } else {
    delete next[stepId];
  }
  return next;
}

/**
 * Calcula la secuencia de pasos con estado de bloqueo (drip secuencial).
 * Un paso queda "locked" si existe algún paso anterior (en orden) que no está
 * marcado como done. Solo el primer paso no-hecho está desbloqueado (activo);
 * los siguientes permanecen bloqueados hasta completarlo.
 *
 * @param {object} restaurant
 * @param {object} [opts] - { nowMs } reloj inyectable
 * @returns {Array<{...step, locked: boolean, doneAt: number|null}>}
 */
export function computeOnboardingSequence(restaurant, opts = {}) {
  const steps = computeOnboardingSteps(restaurant);
  const progress = getOnboardingProgressMap(restaurant);
  const nowMs = opts.nowMs != null ? Number(opts.nowMs) : Date.now();

  let allPreviousDone = true;
  return steps.map((step) => {
    const entry = progress[step.id] || {};
    // onboardingProgress (persistido) tiene prioridad sobre el done derivado
    // de los campos del restaurante. Así un paso marcado a mano persiste.
    const progressDone = Boolean(entry.done);
    const fieldDone = Boolean(step.done);
    const done = progressDone || fieldDone;
    const doneAt = entry.doneAt != null ? Number(entry.doneAt) : null;
    const locked = !allPreviousDone;
    if (done) allPreviousDone = true;
    else allPreviousDone = false;
    return { ...step, done, locked, doneAt };
  });
}

/**
 * Devuelve el primer paso que no está hecho y no está bloqueado (el paso
 * "activo" al que el dueño debería dedicarse ahora). Devuelve null si no hay
 * pasos pendientes desbloqueados (todos hechos o todo bloqueado por un previo
 * que a su vez está desbloqueado → ese es el activo).
 * @param {object} restaurant
 * @returns {object|null}
 */
export function getNextUnlockedStep(restaurant) {
  const sequence = computeOnboardingSequence(restaurant);
  return sequence.find((s) => !s.done && !s.locked) || null;
}

/**
 * Progreso considerando la secuencia: solo cuentan los pasos desbloqueados
 * como "disponibles" para avanzar. Un paso hecho cuenta; un paso bloqueado no
 * cuenta como progreso real hasta que se desbloquee.
 * @param {object} restaurant
 * @returns {{ available: number, total: number, done: number, percent: number, complete: boolean }}
 */
export function computeOnboardingSequenceProgress(restaurant) {
  const sequence = computeOnboardingSequence(restaurant);
  const total = sequence.length;
  const done = sequence.filter((s) => s.done).length;
  const available = sequence.filter((s) => !s.locked).length;
  return {
    available,
    total,
    done,
    percent: available ? Math.round((done / available) * 100) : 100,
    complete: total > 0 && done === total
  };
}

export function computeOnboardingProgress(restaurant) {
  const steps = computeOnboardingSteps(restaurant);
  const total = steps.length;
  const done = steps.filter((s) => s.done).length;
  return {
    steps,
    total,
    done,
    percent: total ? Math.round((done / total) * 100) : 100,
    complete: total > 0 && done === total
  };
}

/**
 * Decisión PURA de visibilidad del checklist. Centraliza la regla
 * (completo / descartado / suprimido → oculto) para poder testearla sin DOM.
 * `suppressed` lo usa el Studio para el modo demo (estás viendo una plantilla,
 * no tu propio local).
 */
export function shouldShowOnboarding(restaurant, options = {}) {
  if (computeOnboardingProgress(restaurant).complete) return false;
  if (options.suppressed) return false;
  if (options.dismissed) return false;
  return true;
}

export function isOnboardingDismissed() {
  try {
    return localStorage.getItem(DISMISS_KEY) === '1';
  } catch (e) {
    return false;
  }
}

export function dismissOnboarding() {
  try {
    localStorage.setItem(DISMISS_KEY, '1');
  } catch (e) {
    /* almacenamiento no disponible: seguimos ocultando la vista */
  }
  const box = document.getElementById('onboardingChecklist');
  if (box) box.style.display = 'none';
}

// Última referencia del restaurante renderizado, para poder refrescar el
// checklist desde cualquier mutación (agregar plato, subir logo, etc.) sin
// tener que pasar el objeto otra vez.
let lastRestaurant = null;

// Predicado de supresión (p.ej. modo demo). El Studio lo registra una vez con
// `() => Boolean(demoMode)`, así el estado VIVO manda sin depender del orden de
// las llamadas (en el demo autenticado el primer render ocurre antes de fijar
// `demoMode`).
let isSuppressed = () => false;

export function setOnboardingSuppressed(predicate) {
  isSuppressed = typeof predicate === 'function' ? predicate : () => false;
}

export function renderOnboardingChecklist(restaurant) {
  if (restaurant) lastRestaurant = restaurant;
  const box = document.getElementById('onboardingChecklist');
  if (!box) return;
  const show = shouldShowOnboarding(lastRestaurant, {
    suppressed: isSuppressed(),
    dismissed: isOnboardingDismissed()
  });
  if (!show) {
    box.style.display = 'none';
    return;
  }
  box.style.display = '';
  const progress = computeOnboardingProgress(lastRestaurant);
  const sequence = computeOnboardingSequence(lastRestaurant);

  const count = document.getElementById('onboardingCount');
  if (count) count.textContent = `${progress.done} de ${progress.total}`;
  const percent = document.getElementById('onboardingPercent');
  if (percent) percent.textContent = `${progress.percent}%`;
  const bar = document.getElementById('onboardingBar');
  if (bar) bar.style.width = `${progress.percent}%`;

  const list = document.getElementById('onboardingSteps');
  if (!list) return;
  list.textContent = '';
  sequence.forEach((step) => {
    const li = document.createElement('li');
    li.className = `onboarding-step${step.done ? ' done' : ''}${step.locked ? ' locked' : ''}`;

    const icon = document.createElement('span');
    icon.className = 'onboarding-step-icon';
    if (step.done) {
      icon.textContent = '✓';
    } else if (step.locked) {
      icon.textContent = '🔒';
      icon.setAttribute('aria-label', 'Bloqueado: completá el paso anterior');
    } else {
      icon.textContent = '○';
    }
    icon.setAttribute('aria-hidden', 'true');

    const body = document.createElement('div');
    body.className = 'onboarding-step-body';
    const title = document.createElement('div');
    title.className = 'onboarding-step-title';
    title.textContent = step.label;
    const hint = document.createElement('div');
    hint.className = 'onboarding-step-hint';
    hint.textContent = step.locked
      ? `Bloqueado hasta completar: ${sequence.find((s) => !s.done && sequence.indexOf(s) < sequence.indexOf(step))?.label || 'el paso anterior'}`
      : step.hint;
    body.appendChild(title);
    body.appendChild(hint);

    li.appendChild(icon);
    li.appendChild(body);

    if (!step.done && !step.locked) {
      const go = document.createElement('button');
      go.type = 'button';
      go.className = 'onboarding-step-go';
      go.textContent = 'Ir →';
      go.setAttribute('data-js-click', `onboardGoToStep|${step.tab}`);
      li.appendChild(go);
    }
    list.appendChild(li);
  });
}

/** Refresca con la última referencia conocida (usado tras mutaciones). */
export function refreshOnboardingChecklist() {
  if (lastRestaurant) renderOnboardingChecklist(lastRestaurant);
}
