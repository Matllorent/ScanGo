/**
 * public/js/studio/autoSave.js
 * ─────────────────────────────
 * Módulo ES para el guardado automático y sincronización del preview en vivo.
 * Extraído de studio.js: triggerAutoSave, saveStudioChanges, reloadPreviewIframe, setPreviewView.
 */

import { normalizeMenuSlug } from './slugField.js';

const TOKEN_KEY = 'menu_pizarron_token'; // legacy: ya no se emite ni se usa

/** Máximo de reintentos automáticos ante conflicto 409 antes de hacer rollback. */
const MAX_SAVE_ATTEMPTS = 3;

/**
 * Dispara el guardado automático con debounce de 1200ms.
 * @param {{ autoSaveTimeout: number|null }} state  — objeto mutable del estado
 * @param {Function} showSaveFeedback  — callback UI
 * @param {Function} saveStudioChangesFn  — función de guardado real
 * @returns {void}
 */
export function triggerAutoSave(state, showSaveFeedback, saveStudioChangesFn) {
  showSaveFeedback('saving');
  clearTimeout(state.autoSaveTimeout);
  state.autoSaveTimeout = setTimeout(saveStudioChangesFn, 1200);
}

/**
 * Guarda los cambios del Studio en el backend y localStorage.
 *
 * Optimistic UI + rollback ante 409:
 *  - Antes del primer fetch se toma un snapshot profundo del `restaurant`.
 *  - Ante un 409 `MENU_CONCURRENCY_CONFLICT`, se ofrece sobrescribir (máx. 3
 *    intentos totales para evitar recursión infinita).
 *  - Si el dueño cancela, no hay `showConfirmDialog` o se agotan los intentos,
 *    se hace ROLLBACK: `restaurant` vuelve al snapshot previo (cero cambios
 *    rechazados quedan en el estado local).
 * @param {object} restaurant  — objeto restaurant del estado global
 * @param {Function} showSaveFeedback  — callback UI
 * @param {Function} reloadPreviewIframeFn  — callback para recargar el iframe
 */
export async function saveStudioChanges(restaurant, showSaveFeedback, reloadPreviewIframeFn) {
  const btn = document.getElementById('btnSaveStudio');
  const btnText = document.getElementById('saveBtnText');

  if (btn) {
    if (btn.dataset.saving === 'true') return;
    btn.dataset.saving = 'true';
    btn.disabled = true;
  }
  if (btnText) btnText.textContent = '⏳ Guardando...';
  showSaveFeedback('saving');

  // Always persist locally first (works offline)
  try {
    localStorage.setItem('menu_pizarron_restaurant', JSON.stringify(restaurant));
  } catch (e) { /* quota exceeded — ignore */ }

  const finishSave = (label, feedbackState = 'saved') => {
    if (btnText) btnText.textContent = label;
    showSaveFeedback(feedbackState);
    setTimeout(() => {
      if (btnText) btnText.textContent = '💾 Guardar Cambios';
      if (btn) {
        btn.disabled = false;
        btn.dataset.saving = 'false';
      }
    }, 1800);
  };

  // ── Snapshot profundo antes del primer fetch (para rollback ante 409) ──
  const snapshot = JSON.parse(JSON.stringify(restaurant));
  let saveAttempts = 0;

  try {
    // Bucle con límite de reintentos para evitar recursión infinita ante
    // conflictos 409 repetidos (otro cliente guardó entre nuestro reintento).
    while (saveAttempts < MAX_SAVE_ATTEMPTS) {
      saveAttempts += 1;

      const headers = window.AuthClient
        ? window.AuthClient.getAuthHeaders({ 'Content-Type': 'application/json' })
        : { 'Content-Type': 'application/json' };
      const offsetNow = -new Date().getTimezoneOffset();
      const dataToSend = { ...restaurant, utcOffsetMinutes: offsetNow };
      const normalizedSlug = normalizeMenuSlug(restaurant.slug);
      if (normalizedSlug) dataToSend.slug = normalizedSlug;
      else delete dataToSend.slug;
      const res = await fetch('/api/studio/save', {
        method: 'POST',
        headers,
        body: JSON.stringify({ restaurantId: restaurant.id, data: dataToSend })
      });

      if (res.status === 401) {
        finishSave('⚠️ Sesión vencida — recargá la página', 'error');
        showSaveFeedback('error');
        return;
      }

      if (res.status === 409) {
        const body = await res.json().catch(() => ({}));
        if (body.code === 'MENU_CONCURRENCY_CONFLICT') {
          // Último intento agotado: forzar rollback sin mostrar diálogo.
          if (saveAttempts >= MAX_SAVE_ATTEMPTS) {
            Object.assign(restaurant, snapshot);
            finishSave('⚠️ Conflicto de edición: cambios descartados. Recargá para ver la versión más nueva.', 'error');
            showSaveFeedback('error');
            return;
          }

          let overwrite = false;
          if (window.showConfirmDialog) {
            try {
              overwrite = await Promise.resolve(window.showConfirmDialog({
                icon: '⚠️',
                title: 'Edición en otro lado',
                message: 'Tu menú fue actualizado en otra pestaña o por otro empleado. Si aceptás, sobrescribís los cambios ajenos con los tuyos. Si cancelás, no se guarda nada: recargá la página para ver la versión más reciente.',
                confirmText: 'Sobrescribir igual',
                confirmClass: 'btn-danger'
              })) || false;
            } catch {
              overwrite = false;
            }
          }

          if (overwrite) {
            // Reconocer la versión ajena como base → el servidor nos deja guardar
            restaurant.updatedAt = body.currentUpdatedAt || restaurant.updatedAt;
            continue; // reintenta con la versión vigente
          }

          // Usuario canceló: rollback y no guarda.
          Object.assign(restaurant, snapshot);
          finishSave('⚠️ Conflicto de edición: cambios descartados. Recargá para ver la versión más nueva.', 'error');
          showSaveFeedback('error');
          return;
        }
        throw new Error(`HTTP ${res.status}`);
      }

      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const savedBody = await res.json().catch(() => ({}));
      // La respuesta devuelve el restaurante con su updatedAt fresco: lo tomamos
      // como nuestra nueva base de versionado (evita falsos 409 en el próximo save).
      if (savedBody && savedBody.restaurant && savedBody.restaurant.updatedAt) {
        restaurant.updatedAt = savedBody.restaurant.updatedAt;
      }
      // El server es la autoridad del slug (en el alta lo deriva del nombre):
      // sincronizamos el estado y el input para que la URL mostrada sea la real.
      if (savedBody && savedBody.restaurant && savedBody.restaurant.slug) {
        restaurant.slug = savedBody.restaurant.slug;
        const slugInput = document.getElementById('inputLocalSlug');
        if (slugInput && document.activeElement !== slugInput) {
          slugInput.value = savedBody.restaurant.slug;
        }
      }
      finishSave('✓ Guardado', 'saved');
      showSaveFeedback('saved');
      if (typeof reloadPreviewIframeFn === 'function') reloadPreviewIframeFn();
      return;
    }
  } catch (err) {
    // Offline o error de red: quedó guardado local, se reintenta al volver.
    finishSave('📶 Sin conexión — guardado local', 'error');
    showSaveFeedback('error');
  }
}

/**
 * Recarga el iframe de preview con cache-buster.
 * Sin dirección válida NO se navega (antes se pedía `/m/` o `/m/demo` y el
 * simulador mostraba "Restaurante no encontrado"): se muestra un estado vacío
 * honesto hasta que exista un slug real.
 * @param {string} slug — slug del restaurante
 */
export function reloadPreviewIframe(slug) {
  const iframe = document.getElementById('previewIframe');
  const device = document.getElementById('previewDevice');
  const empty = document.getElementById('previewEmptyState');
  const normalized = normalizeMenuSlug(slug);
  if (!normalized) {
    if (iframe) iframe.removeAttribute('src');
    if (device) device.hidden = true;
    if (empty) empty.hidden = false;
    return;
  }
  if (device) device.hidden = false;
  if (empty) empty.hidden = true;
  if (iframe) iframe.src = `/m/${normalized}?t=${Date.now()}`;
}

/**
 * Sincroniza el iframe de preview en vivo via postMessage.
 * @param {object} restaurant  — datos completos del restaurante
 */
export function syncLivePreviewIframe(restaurant) {
  if (!restaurant || !normalizeMenuSlug(restaurant.slug)) return;
  const iframe = document.getElementById('previewIframe');
  if (iframe && iframe.contentWindow) {
    iframe.contentWindow.postMessage({ type: 'UPDATE_LIVE_PREVIEW', data: restaurant }, window.location.origin);
  }
}
