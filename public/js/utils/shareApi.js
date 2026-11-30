/**
 * public/js/utils/shareApi.js
 * ─────────────────────────────
 * Helper unificado para compartir contenido usando la Web Share API
 * (navigator.share) con fallbacks gracefully degradados:
 *  1. navigator.share (móviles modernos)
 *  2. navigator.clipboard.writeText (copiar enlace al portapapeles)
 *  3. https://wa.me/?text=... (abrir WhatsApp con el link prellenado)
 *  4. prompt (último recurso, solo desktop antiguo)
 *
 * Nunca usa atributos on*=. Todo se dispara mediante data-js-click +
 * dom-bindings.js (CSP-safe: script-src-attr 'none').
 *
 * @module shareApi
 */

/**
 * Comparte una URL usando Web Share API con fallbacks.
 * @param {object} opts
 * @param {string} opts.title - Título del contenido compartido
 * @param {string} opts.text - Texto descriptivo
 * @param {string} opts.url - URL a compartir
 * @param {boolean} opts.forceWhatsApp - si es true, omite navigator.share y abre wa.me directamente
 * @returns {Promise<void>}
 */
export async function shareUrl({ title, text, url, forceWhatsApp = false } = {}) {
  const finalUrl = url || window.location.href;
  const finalText = text || '';
  const finalTitle = title || document.title || 'ScanGo';

  // Si se pide WhatsApp explícitamente, ir directo a wa.me (evita que el
  // usuario tenga que elegir la app en el menú nativo de compartir).
  if (forceWhatsApp) {
    const waText = encodeURIComponent(`${finalText}\n${finalUrl}`);
    const waUrl = `https://wa.me/?text=${waText}`;
    try {
      window.open(waUrl, '_blank');
    } catch (e) {
      // Si falla window.open (pop-up blocked), intentar copiar al portapapeles
      await _copyToClipboard(finalUrl);
    }
    return;
  }

  // 1. Web Share API nativa (disponible en móviles modernos)
  if (typeof navigator !== 'undefined' && navigator.share) {
    try {
      await navigator.share({ title: finalTitle, text: finalText, url: finalUrl });
      return;
    } catch (e) {
      // El usuario canceló el compartir o falló: continuar con fallbacks
    }
  }

  // 2. Portapapeles
  if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(finalUrl);
      return;
    } catch (e) {
      // Continuar al siguiente fallback
    }
  }

  // 3. Último recurso: prompt para copiar manualmente
  try {
    window.prompt('Copiá este enlace para compartir:', finalUrl);
  } catch (e) {
    // No hay nada más que hacer
  }
}

/**
 * Abre WhatsApp con un mensaje prellenado (sin usar Web Share API).
 * @param {string} phone - Número de teléfono (con o sin código de país)
 * @param {string} text - Mensaje a enviar
 * @returns {void}
 */
export function shareWhatsApp(phone, text) {
  const digits = String(phone || '').replace(/\D/g, '');
  const waUrl = `https://wa.me/${digits}?text=${encodeURIComponent(text || '')}`;
  try {
    window.open(waUrl, '_blank');
  } catch (e) {
    // Si falla, intentar copiar el enlace al portapapeles
    _copyToClipboard(waUrl);
  }
}

/**
 * Copia texto al portapapeles. No lanza si falla.
 * @param {string} text
 * @returns {Promise<void>}
 */
async function _copyToClipboard(text) {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
    }
  } catch (e) {
    // Ignorar errores de portapapeles
  }
}
