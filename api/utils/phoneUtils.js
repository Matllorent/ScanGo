/**
 * api/utils/phoneUtils.js
 * ───────────────────────
 * Utilidades comunes de normalización y enmascaramiento de teléfonos.
 * Centraliza la lógica que antes estaba duplicada en:
 *   - api/utils/birthdayNudge.js (normalizePhone, maskPhone)
 *   - api/utils/reviewNudge.js (normalizePhoneLoose)
 *   - api/utils/recoveryCoupons.js (normalizePhoneDigits)
 *   - api/utils/sanitizeRestaurant.js (sanitizePhone)
 *   - api/services/loyalty.js (maskEmail, maskPhone)
 *   - api/services/email.js (maskEmail)
 *   - api/routes/reservations.js (maskPhoneForAudit)
 *
 * Todas las funciones son puras (cero I/O, cero mutación de entrada).
 */

/**
 * Normaliza un teléfono a dígitos E.164-ish (sin +, sin 00, sin espacios/guiones).
 * Valida longitud entre 7 y 15 dígitos. Retorna null si es inválido.
 * @param {string|null|undefined} raw - Teléfono crudo (ej. "+598 99 123 456", "0059899123456")
 * @returns {string|null} Dígitos normalizados o null si inválido
 */
function normalizePhone(raw) {
  if (!raw) return null;
  let digits = String(raw).replace(/[^\d+]/g, '');
  if (digits.startsWith('+')) digits = digits.slice(1);
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.length < 7 || digits.length > 15) return null;
  return digits;
}

/**
 * Normaliza un teléfono a dígitos SIN validar longitud.
 * Retorna '' si está vacío. Usado para comparar teléfonos sin rechazar por longitud.
 * @param {string|null|undefined} raw - Teléfono crudo
 * @returns {string} Dígitos normalizados (puede estar vacío)
 */
function normalizePhoneDigits(raw) {
  if (!raw) return '';
  let digits = String(raw).replace(/[^\d+]/g, '');
  if (digits.startsWith('+')) digits = digits.slice(1);
  if (digits.startsWith('00')) digits = digits.slice(2);
  return digits;
}

/**
 * Sanitiza un teléfono para guardado: solo dígitos y signo +.
 * No quita + ni 00. No valida longitud.
 * @param {string|null|undefined} phone - Teléfono crudo
 * @returns {string} Teléfono sanitizado (puede estar vacío)
 */
function sanitizePhone(phone) {
  if (!phone) return '';
  return String(phone).replace(/[^0-9+]/g, '').slice(0, 20);
}

/**
 * Enmascara un teléfono para logs y payloads públicos.
 * Ej: "59899123456" → "598***56"
 * @param {string|null|undefined} phone - Teléfono normalizado (solo dígitos)
 * @returns {string} Teléfono enmascarado o '' si inválido
 */
function maskPhone(phone) {
  const normalized = normalizePhone(phone);
  if (!normalized) return '';
  if (normalized.length <= 5) return '*'.repeat(normalized.length);
  return normalized.slice(0, 3) + '***' + normalized.slice(-2);
}

/**
 * Enmascara una dirección de email para logs.
 * Ej: "juan.perez@x.com" → "j***@x.com"
 * @param {string|null|undefined} email - Email crudo
 * @returns {string} Email enmascarado
 */
function maskEmail(email) {
  const s = String(email || '');
  const at = s.lastIndexOf('@');
  if (at <= 1) return s.length ? s[0] + '***' : '***';
  return s.slice(0, 1) + '***' + s.slice(at);
}

/**
 * Enmascara una lista de emails para logs.
 * @param {string|string[]} to - Email o lista de emails
 * @returns {string} Emails enmascarados separados por coma
 */
function maskEmailList(to) {
  const arr = Array.isArray(to) ? to : [to];
  return arr.map(maskEmail).join(', ');
}

module.exports = {
  normalizePhone,
  normalizePhoneDigits,
  sanitizePhone,
  maskPhone,
  maskEmail,
  maskEmailList
};
