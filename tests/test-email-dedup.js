/**
 * tests/test-email-dedup.js
 * ─────────────────────────
 * Deduplicación de envíos de email (Bloque 5).
 *
 * Valida api/utils/emailDedup.js:
 *  - isEmailSentRecently: falso la primera vez, true dentro del TTL
 *  - recordEmailSent: idempotente (no duplica el mismo email:type)
 *  - TTL: pasado el plazo, se permite reenviar
 *  - Clave distinta por tipo: mismo email, tipo distinto → no dedup
 *  - purgeOldSent: elimina entradas viejas
 *  - Cero mutación de la entrada
 *
 * Cero mocks: archivo JSON real en data/ (aislado por test-data-guard).
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const os = require('os');

const SENT_FILE = path.join(process.cwd(), 'data', 'email_sent.json');

async function runTests() {
  console.log('🧪 Iniciando verificación de Deduplicación de Emails (Bloque 5)...');

  // Isolamos el archivo de sent para este test
  const backup = fs.existsSync(SENT_FILE) ? fs.readFileSync(SENT_FILE, 'utf8') : null;
  try {
    fs.writeFileSync(SENT_FILE, '[]');

    const { isEmailSentRecently, recordEmailSent, purgeOldSent, dedupKey, DEFAULT_TTL_DAYS } = require('../api/utils/emailDedup');

    // ── 1) Primera vez: no enviado ────────────────────────────────────────
    const now = Date.now();
    const r1 = isEmailSentRecently('juan@mail.com', 'welcome', now);
    assert.strictEqual(r1.sent, false, 'primera vez: no enviado');
    assert.strictEqual(r1.entry, null, 'sin entrada previa');

    // ── 2) Registrar y verificar dentro del TTL ───────────────────────────
    const added = recordEmailSent('juan@mail.com', 'welcome', now);
    assert.strictEqual(added.added, true, 'primer registro: added=true');

    const r2 = isEmailSentRecently('juan@mail.com', 'welcome', now);
    assert.strictEqual(r2.sent, true, 'dentro del TTL: enviado=true');
    assert.strictEqual(r2.entry.email, 'juan@mail.com|welcome', 'clave dedup correcta');

    // ── 3) Idempotencia: registrar de nuevo no duplica ────────────────────
    const added2 = recordEmailSent('juan@mail.com', 'welcome', now);
    assert.strictEqual(added2.added, false, 're-registro: added=false (idempotente)');
    const entries = JSON.parse(fs.readFileSync(SENT_FILE, 'utf8'));
    const welcomeEntries = entries.filter((e) => e.email === 'juan@mail.com|welcome');
    assert.strictEqual(welcomeEntries.length, 1, 'solo una entrada para juan@mail.com|welcome');

    // ── 4) Mismo email, tipo distinto → NO dedup ──────────────────────────
    const r3 = isEmailSentRecently('juan@mail.com', 'review_nudge', now);
    assert.strictEqual(r3.sent, false, 'tipo distinto: no dedup');
    recordEmailSent('juan@mail.com', 'review_nudge', now);
    const r3b = isEmailSentRecently('juan@mail.com', 'review_nudge', now);
    assert.strictEqual(r3b.sent, true, 'tipo distinto registrado: ahora sí dedup');

    // ── 5) Otro email, mismo tipo → NO dedup ──────────────────────────────
    const r4 = isEmailSentRecently('maria@mail.com', 'welcome', now);
    assert.strictEqual(r4.sent, false, 'otro email: no dedup');

    // ── 6) TTL expirado → se permite reenviar ─────────────────────────────
    const ttlDays = 1;
    const oldMs = now - (ttlDays + 1) * 24 * 60 * 60 * 1000; // un día más viejo que el TTL
    recordEmailSent('pedro@mail.com', 'dunning_reminder', oldMs);
    const r5 = isEmailSentRecently('pedro@mail.com', 'dunning_reminder', now, ttlDays);
    assert.strictEqual(r5.sent, false, 'TTL expirado: no dedup, se permite reenviar');

    // ── 7) Entrada dentro del TTL con ttlDays personalizado ───────────────
    recordEmailSent('ana@mail.com', 'promo', now);
    const r6 = isEmailSentRecently('ana@mail.com', 'promo', now, ttlDays);
    assert.strictEqual(r6.sent, true, 'TTL personalizado dentro del plazo: dedup');

    // ── 8) purgeOldSent elimina entradas viejas ───────────────────────────
    const muyViejo = now - 100 * 24 * 60 * 60 * 1000; // 100 días atrás
    recordEmailSent('viejo@mail.com', 'old', muyViejo);
    const before = JSON.parse(fs.readFileSync(SENT_FILE, 'utf8')).length;
    const purged = purgeOldSent(90, now);
    assert.ok(purged >= 1, `purge eliminó al menos 1 entrada (purged=${purged})`);
    const after = JSON.parse(fs.readFileSync(SENT_FILE, 'utf8')).length;
    assert.ok(after < before, 'purge redujo la cantidad de entradas');

    // ── 9) DEFAULT_TTL_DAYS = 30 ──────────────────────────────────────────
    assert.strictEqual(DEFAULT_TTL_DAYS, 30, 'TTL por defecto 30 días');

    // ── 10) dedupKey estable ──────────────────────────────────────────────
    assert.strictEqual(dedupKey('Juan@Mail.Com ', 'Welcome'), 'juan@mail.com|Welcome', 'clave normalizada lowercase+trim');

    console.log('✓ Deduplicación de emails: todas las aserciones pasaron');
  } finally {
    // Restaurar archivo original
    if (backup !== null) fs.writeFileSync(SENT_FILE, backup);
    else {
      try { fs.unlinkSync(SENT_FILE); } catch { /* no existía */ }
    }
  }

  console.log('✅ Pruebas de Deduplicación de Emails aprobadas\n');
}

runTests().catch((err) => {
  console.error('❌ test-email-dedup falló:', err);
  process.exit(1);
});
