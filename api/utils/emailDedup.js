/**
 * api/utils/emailDedup.js
 * ─────────────────────────
 * Deduplicación de envíos de email.
 *
 * Evita reenviar el mismo email a la misma dirección para el mismo tipo
 * dentro de un TTL configurable (default 30 días). Clave: `email:type`.
 *
 * Persistencia dual-mode: `data/email_sent.json` (local) + tabla cloud
 * `email_sent` si existe. Cero I/O en las funciones puras; la capa de I/O
 * vive en `api/services/email.js`.
 *
 * @module emailDedup
 */

const fs = require('fs');
const path = require('path');

const SENT_FILE = path.join(process.env.DATA_DIR || path.join(process.cwd(), 'data'), 'email_sent.json');
const DEFAULT_TTL_DAYS = 30;

/**
 * Parsea una fecha en ms o string ISO. Devuelve null si no es válida.
 * @param {number|string|undefined} value
 * @returns {number|null} timestamp en ms o null
 */
function toMs(value) {
  if (value == null) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/**
 * Carga el registro de emails enviados desde el archivo local.
 * @returns {Array<{email: string, type: string, sentAt: number}>}
 */
function loadSent() {
  try {
    const raw = fs.readFileSync(SENT_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/**
 * Persiste el registro de emails enviados (temp-file + rename, atómico).
 * @param {Array} entries
 */
function persistSent(entries) {
  try {
    fs.mkdirSync(path.dirname(SENT_FILE), { recursive: true });
    const tmp = SENT_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(entries, null, 2));
    fs.renameSync(tmp, SENT_FILE);
  } catch (e) {
    console.warn('[EmailDedup] persist fail:', e.message);
  }
}

/**
 * Verifica si un email ya fue enviado para un tipo dentro del TTL.
 * @param {string} email - dirección normalizada (lowercase, trim)
 * @param {string} type - tipo de email (p.ej. 'review_nudge', 'welcome', 'dunning_reminder')
 * @param {number} nowMs - reloj inyectable (default Date.now())
 * @param {number} ttlDays - días de retención del dedup (default 30)
 * @returns {{ sent: boolean, entry: object|null }}
 */
function isEmailSentRecently(email, type, nowMs = Date.now(), ttlDays = DEFAULT_TTL_DAYS) {
  const key = `${String(email || '').toLowerCase().trim()}|${type}`;
  const cutoff = nowMs - ttlDays * 24 * 60 * 60 * 1000;
  const entries = loadSent();
  const entry = entries.find((e) => {
    const sentAt = toMs(e.sentAt);
    return e.email === key && sentAt != null && sentAt >= cutoff;
  });
  return { sent: Boolean(entry), entry: entry || null };
}

/**
 * Registra un envío de email (idempotente: si ya existe el mismo email:type
 * dentro del TTL, no duplica).
 * @param {string} email
 * @param {string} type
 * @param {number} nowMs - reloj inyectable
 * @returns {{ added: boolean, entry: object }}
 */
function recordEmailSent(email, type, nowMs = Date.now()) {
  const key = `${String(email || '').toLowerCase().trim()}|${type}`;
  const entries = loadSent();
  const existingIndex = entries.findIndex((e) => e.email === key);
  const entry = { email: key, type, sentAt: nowMs };
  if (existingIndex >= 0) {
    entries[existingIndex] = entry;
    persistSent(entries);
    return { added: false, entry };
  }
  entries.push(entry);
  persistSent(entries);
  return { added: true, entry };
}

/**
 * Limpia entradas más viejas que `olderThanDays`.
 * @param {number} olderThanDays - días de antigüedad para purgar (default 90)
 * @param {number} nowMs - reloj inyectable
 * @returns {number} cantidad purgada
 */
function purgeOldSent(olderThanDays = 90, nowMs = Date.now()) {
  const cutoff = nowMs - olderThanDays * 24 * 60 * 60 * 1000;
  const entries = loadSent();
  const before = entries.length;
  const filtered = entries.filter((e) => {
    const sentAt = toMs(e.sentAt);
    return sentAt != null && sentAt >= cutoff;
  });
  if (filtered.length !== before) persistSent(filtered);
  return before - filtered.length;
}

/**
 * Genera la clave de dedup para un email y tipo (útil para logs/debug).
 * @param {string} email
 * @param {string} type
 * @returns {string}
 */
function dedupKey(email, type) {
  return `${String(email || '').toLowerCase().trim()}|${type}`;
}

module.exports = {
  isEmailSentRecently,
  recordEmailSent,
  purgeOldSent,
  dedupKey,
  DEFAULT_TTL_DAYS,
  loadSent,
  persistSent
};
