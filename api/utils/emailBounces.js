/**
 * api/utils/emailBounces.js
 * ──────────────────────────
 * Manejo de bounces (hard/soft) y lista de suppression de emails.
 *
 * Clasifica errores de envío (Resend/SMTP) en:
 *   - hard: dirección inexistente / dominio inexistente (5.x.x SMTP) → suprimir inmediatamente
 *   - soft: bloqueo temporal / buzón lleno (4.x.x SMTP) → reintentar, suprimir tras N intentos
 *   - other: error de red / auth / cuota → no suprimir, reintentar normalmente
 *
 * Persistencia: `data/email_bounces.json` (local). Dual-write a tabla cloud
 * `email_bounces` si existe.
 *
 * Cero I/O en las funciones puras; la capa de I/O vive en `api/services/email.js`.
 *
 * @module emailBounces
 */

const fs = require('fs');
const path = require('path');

const BOUNCES_FILE = path.join(process.env.DATA_DIR || path.join(process.cwd(), 'data'), 'email_bounces.json');
const DEFAULT_MAX_ATTEMPTS = 3;

/**
 * Carga el registro de bounces desde el archivo local.
 * @returns {Array<{email: string, type: 'hard'|'soft', bouncedAt: number, attempts: number}>}
 */
function loadBounces() {
  try {
    const raw = fs.readFileSync(BOUNCES_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/**
 * Persiste el registro de bounces (temp-file + rename, atómico).
 * @param {Array} entries
 */
function persistBounces(entries) {
  try {
    fs.mkdirSync(path.dirname(BOUNCES_FILE), { recursive: true });
    const tmp = BOUNCES_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(entries, null, 2));
    fs.renameSync(tmp, BOUNCES_FILE);
  } catch (e) {
    console.warn('[EmailBounces] persist fail:', e.message);
  }
}

/**
 * Clasifica un error de envío de email.
 * @param {Error|object|null|undefined} error - error de envío (Resend/SMTP)
 * @returns {{ type: 'hard'|'soft'|'other', reason: string }}
 */
function classifyBounce(error) {
  if (!error) return { type: 'other', reason: 'no_error' };

  const message = String(error.message || error || '');
  const statusCode = Number(error.statusCode || error.status || 0);
  const code = String(error.code || '');

  // Resend devuelve errores con message tipo "Email address is not verified" o
  // SMTP-like "550 5.1.1 User unknown" / "450 4.2.2 Mailbox full".
  const lower = message.toLowerCase();

  // Hard bounce: dirección inexistente, dominio inexistente, usuario no encontrado
  const hardPatterns = [
    /5\.1\.1/,           // SMTP permanent failure: user unknown
    /user.?unknown/,
    /mailbox.?not.?found/,
    /does not exist/,
    /no such user/,
    /invalid recipient/,
    /domain not found/,
    /mx record/,
    /address not found/
  ];
  for (const pat of hardPatterns) {
    if (pat.test(lower) || (statusCode >= 500 && statusCode < 600 && /unknown|not exist|not found|invalid/i.test(lower))) {
      return { type: 'hard', reason: message || 'hard_bounce' };
    }
  }

  // Soft bounce: bloqueo temporal, buzón lleno, rate limit del destinatario
  const softPatterns = [
    /4\.2\.2/,           // SMTP temporary failure: mailbox full
    /4\.4\.1/,           // SMTP temporary failure: connection timeout
    /mailbox full/,
    /quota exceeded/,
    /temporary failure/,
    /rate.?limit/,
    /try again later/,
    /greylisted/
  ];
  for (const pat of softPatterns) {
    if (pat.test(lower) || (statusCode >= 400 && statusCode < 500 && !/unknown|not exist|not found|invalid/i.test(lower))) {
      return { type: 'soft', reason: message || 'soft_bounce' };
    }
  }

  return { type: 'other', reason: message || 'other_error' };
}

/**
 * Verifica si una dirección está suprimida (hard bounce previo, o soft bounce
 * que acumuló suficientes intentos y fue suprimido).
 * @param {string} email
 * @returns {boolean}
 */
function isSuppressed(email) {
  const key = String(email || '').toLowerCase().trim();
  const entries = loadBounces();
  return entries.some((e) => e.email === key && (e.type === 'hard' || e.type === 'suppressed'));
}

/**
 * Registra un bounce. Si es hard → suprime inmediatamente.
 * Si es soft → incrementa intentos; si llega a maxAttempts, suprime.
 * @param {string} email
 * @param {string} type - 'hard'|'soft' (resultado de classifyBounce)
 * @param {number} nowMs - reloj inyectable
 * @param {number} maxAttempts - intentos soft antes de suprimir (default 3)
 * @returns {{ added: boolean, suppressed: boolean, entry: object }}
 */
function recordBounce(email, type, nowMs = Date.now(), maxAttempts = DEFAULT_MAX_ATTEMPTS) {
  const key = String(email || '').toLowerCase().trim();
  const entries = loadBounces();
  const idx = entries.findIndex((e) => e.email === key);

  if (type === 'hard') {
    const entry = { email: key, type: 'hard', bouncedAt: nowMs, attempts: 1 };
    if (idx >= 0) entries[idx] = entry;
    else entries.push(entry);
    persistBounces(entries);
    return { added: idx < 0, suppressed: true, entry };
  }

  // soft
  if (idx >= 0) {
    const entry = entries[idx];
    entry.attempts = Math.max(1, (entry.attempts || 0) + 1);
    entry.bouncedAt = nowMs;
    entry.type = 'soft';
    const suppressed = entry.attempts >= maxAttempts;
    if (suppressed) entry.type = 'suppressed';
    persistBounces(entries);
    return { added: false, suppressed, entry };
  }

  const entry = { email: key, type: 'soft', bouncedAt: nowMs, attempts: 1 };
  const suppressed = maxAttempts <= 1;
  if (suppressed) entry.type = 'suppressed';
  entries.push(entry);
  persistBounces(entries);
  return { added: true, suppressed, entry };
}

/**
 * Limpia bounces más viejos que `olderThanDays` (excepto los suprimidos, que
 * se mantienen para evitar reenviar a direcciones muertas).
 * @param {number} olderThanDays - días de antigüedad para purgar (default 90)
 * @param {number} nowMs - reloj inyectable
 * @returns {number} cantidad purgada
 */
function purgeOldBounces(olderThanDays = 90, nowMs = Date.now()) {
  const cutoff = nowMs - olderThanDays * 24 * 60 * 60 * 1000;
  const entries = loadBounces();
  const before = entries.length;
  const filtered = entries.filter((e) => {
    const bouncedAt = Number(e.bouncedAt || 0);
    // Los suprimidos (hard bounce) se conservan siempre
    if (e.type === 'suppressed' || e.type === 'hard') return true;
    return bouncedAt >= cutoff;
  });
  if (filtered.length !== before) persistBounces(filtered);
  return before - filtered.length;
}

/**
 * Genera la clave de dedup para un email (útil para logs/debug).
 * @param {string} email
 * @returns {string}
 */
function bounceKey(email) {
  return String(email || '').toLowerCase().trim();
}

module.exports = {
  classifyBounce,
  isSuppressed,
  recordBounce,
  purgeOldBounces,
  bounceKey,
  DEFAULT_MAX_ATTEMPTS,
  loadBounces,
  persistBounces
};
