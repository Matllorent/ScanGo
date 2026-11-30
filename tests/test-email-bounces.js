/**
 * tests/test-email-bounces.js
 * ────────────────────────────
 * Manejo de bounces y lista de suppression (Bloque 5).
 *
 * Valida api/utils/emailBounces.js:
 *  - classifyBounce: hard (5.1.1, user unknown), soft (4.2.2, mailbox full), other
 *  - recordBounce: hard suprime inmediatamente; soft tras N intentos suprime
 *  - isSuppressed: hard bounce → suprimido
 *  - purgeOldBounces: elimina soft viejos, conserva hard/suppressed
 *  - Cero mutación de la entrada
 *
 * Cero mocks: archivo JSON real en data/ (aislado por test-data-guard).
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const BOUNCES_FILE = path.join(process.cwd(), 'data', 'email_bounces.json');

async function runTests() {
  console.log('🧪 Iniciando verificación de Manejo de Bounces (Bloque 5)...');

  const backup = fs.existsSync(BOUNCES_FILE) ? fs.readFileSync(BOUNCES_FILE, 'utf8') : null;
  try {
    fs.writeFileSync(BOUNCES_FILE, '[]');

    const { classifyBounce, isSuppressed, recordBounce, purgeOldBounces, DEFAULT_MAX_ATTEMPTS } = require('../api/utils/emailBounces');

    const now = Date.now();

    // ── 1) classifyBounce: hard ───────────────────────────────────────────
    const hard1 = classifyBounce(new Error('550 5.1.1 User unknown'));
    assert.strictEqual(hard1.type, 'hard', '5.1.1 → hard');
    assert.ok(hard1.reason, 'hard tiene reason');

    const hard2 = classifyBounce(new Error('User unknown'));
    assert.strictEqual(hard2.type, 'hard', 'user unknown → hard');

    const hard3 = classifyBounce(new Error('Domain not found'));
    assert.strictEqual(hard3.type, 'hard', 'domain not found → hard');

    // status 5xx con mensaje de no existe → hard
    const hard4 = classifyBounce({ message: '5.1.1 invalid recipient', statusCode: 550 });
    assert.strictEqual(hard4.type, 'hard', 'status 550 + invalid recipient → hard');

    // ── 2) classifyBounce: soft ───────────────────────────────────────────
    const soft1 = classifyBounce(new Error('450 4.2.2 Mailbox full'));
    assert.strictEqual(soft1.type, 'soft', '4.2.2 → soft');

    const soft2 = classifyBounce(new Error('Mailbox full'));
    assert.strictEqual(soft2.type, 'soft', 'mailbox full → soft');

    const soft3 = classifyBounce(new Error('Temporary failure'));
    assert.strictEqual(soft3.type, 'soft', 'temporary failure → soft');

    const soft4 = classifyBounce({ message: '4.4.1 connection timeout', statusCode: 421 });
    assert.strictEqual(soft4.type, 'soft', 'status 421 → soft');

    // ── 3) classifyBounce: other ──────────────────────────────────────────
    const other1 = classifyBounce(new Error('Network timeout'));
    assert.strictEqual(other1.type, 'other', 'network timeout → other');

    const other2 = classifyBounce(new Error('Invalid API key'));
    assert.strictEqual(other2.type, 'other', 'invalid api key → other');

    const other3 = classifyBounce(null);
    assert.strictEqual(other3.type, 'other', 'null error → other');

    // ── 4) recordBounce: hard suprime inmediatamente ──────────────────────
    const h = recordBounce('muerto@mail.com', 'hard', now);
    assert.strictEqual(h.suppressed, true, 'hard bounce → suppressed=true');
    assert.strictEqual(isSuppressed('muerto@mail.com'), true, 'isSuppressed después de hard');

    // ── 5) recordBounce: soft no suprime al instante (maxAttempts=3) ──────
    const s1 = recordBounce('lento@mail.com', 'soft', now, 3);
    assert.strictEqual(s1.suppressed, false, 'soft primer intento: no suprimido');
    assert.strictEqual(isSuppressed('lento@mail.com'), false, 'soft no está en suppression');

    const s2 = recordBounce('lento@mail.com', 'soft', now, 3);
    assert.strictEqual(s2.suppressed, false, 'soft segundo intento: no suprimido');

    const s3 = recordBounce('lento@mail.com', 'soft', now, 3);
    assert.strictEqual(s3.suppressed, true, 'soft tercer intento: suprimido (maxAttempts=3)');
    assert.strictEqual(isSuppressed('lento@mail.com'), true, 'soft tras N intentos → isSuppressed');

    // ── 6) DEFAULT_MAX_ATTEMPTS = 3 ───────────────────────────────────────
    assert.strictEqual(DEFAULT_MAX_ATTEMPTS, 3, 'maxAttempts por defecto 3');

    // ── 7) purgeOldBounces conserva hard/suppressed, elimina soft viejos ──
    const muyViejo = now - 100 * 24 * 60 * 60 * 1000; // 100 días atrás
    recordBounce('viejo-soft@mail.com', 'soft', muyViejo, 3);
    recordBounce('viejo-hard@mail.com', 'hard', muyViejo);
    recordBounce('suprimido@mail.com', 'hard', muyViejo);

    const before = JSON.parse(fs.readFileSync(BOUNCES_FILE, 'utf8')).length;
    const purged = purgeOldBounces(90, now);
    const after = JSON.parse(fs.readFileSync(BOUNCES_FILE, 'utf8')).length;

    // viejo-soft debería purgarse (soft, >90 días, <3 intentos)
    const entries = JSON.parse(fs.readFileSync(BOUNCES_FILE, 'utf8'));
    const viejoSoft = entries.find((e) => e.email === 'viejo-soft@mail.com');
    assert.strictEqual(viejoSoft, undefined, 'soft viejo >90d purgado');

    // viejo-hard y suprimido deben conservarse
    const viejoHard = entries.find((e) => e.email === 'viejo-hard@mail.com');
    assert.ok(viejoHard, 'hard viejo se conserva');
    const suprimido = entries.find((e) => e.email === 'suprimido@mail.com');
    assert.ok(suprimido, 'suppressed se conserva');

    assert.ok(purged >= 1, `purge eliminó al menos 1 (purged=${purged})`);
    assert.ok(after < before, 'purge redujo la cantidad');

    console.log('✓ Manejo de bounces: todas las aserciones pasaron');
  } finally {
    if (backup !== null) fs.writeFileSync(BOUNCES_FILE, backup);
    else {
      try { fs.unlinkSync(BOUNCES_FILE); } catch { /* no existía */ }
    }
  }

  console.log('✅ Pruebas de Manejo de Bounces aprobadas\n');
}

runTests().catch((err) => {
  console.error('❌ test-email-bounces falló:', err);
  process.exit(1);
});
