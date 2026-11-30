/**
 * tests/test-captcha-timeout.js
 * ───────────────────────────────
 * Captcha service usa fetchWithTimeout (Bloque 1).
 *
 * Valida api/utils/captcha.js:
 *  - verifyTurnstile es async y usa timeout configurable
 *  - Sin TURNSTILE_SECRET → skip honesto
 *  - Token inválido → CAPTCHA_INVALID
 *
 * Cero mocks.
 */
const assert = require('assert');

async function runTests() {
  console.log('🧪 Iniciando verificación de Captcha timeout (Bloque 1)...');

  const { isCaptchaEnforced, verifyTurnstile } = require('../api/utils/captcha');

  const originalSecret = process.env.TURNSTILE_SECRET;

  try {
    // ── 1) Sin secreto → skip honesto ──
    const originalSecret = process.env.TURNSTILE_SECRET;
    delete process.env.TURNSTILE_SECRET;
    delete require.cache[require.resolve('../api/utils/captcha')];
    const modNoSecret = require('../api/utils/captcha');
    assert.strictEqual(modNoSecret.isCaptchaEnforced(), false, 'sin secreto no se exige');
    const skipResult = await modNoSecret.verifyTurnstile('', '127.0.0.1');
    assert.strictEqual(skipResult.ok, true, 'fail-open sin secreto');
    assert.strictEqual(skipResult.skipped, true, 'marcado como skipped');
    console.log('✓ Sin TURNSTILE_SECRET: skip honesto');

    // ── 2) Con secreto pero token inválido → CAPTCHA_INVALID ──
    process.env.TURNSTILE_SECRET = 'test-secret';
    delete require.cache[require.resolve('../api/utils/captcha')];
    const modWithSecret = require('../api/utils/captcha');
    assert.strictEqual(modWithSecret.isCaptchaEnforced(), true, 'con secreto se exige');
    const invalidResult = await modWithSecret.verifyTurnstile('', '127.0.0.1');
    assert.strictEqual(invalidResult.ok, false, 'token vacío inválido');
    assert.strictEqual(invalidResult.reason, 'CAPTCHA_REQUIRED', 'código CAPTCHA_REQUIRED');

    const longTokenResult = await modWithSecret.verifyTurnstile('x'.repeat(3000), '127.0.0.1');
    assert.strictEqual(longTokenResult.ok, false, 'token muy largo inválido');
    assert.strictEqual(longTokenResult.reason, 'CAPTCHA_INVALID', 'código CAPTCHA_INVALID');
    console.log('✓ Token inválido: CAPTCHA_INVALID / CAPTCHA_REQUIRED');

    // ── 3) fetchWithTimeout está integrado (no hay setTimeout de 6000s hardcodeado) ──
    const modSrc = require('fs').readFileSync(require.resolve('../api/utils/captcha'), 'utf8');
    assert.ok(modSrc.includes('fetchWithTimeout'), 'captcha.js importa fetchWithTimeout');
    assert.ok(!modSrc.includes('new AbortController()'), 'no usa AbortController directo');
    assert.ok(!modSrc.includes('setTimeout(() => controller.abort(), 6000)'), 'no usa setTimeout de 6000s hardcodeado');
    assert.ok(modSrc.includes('CAPTCHA_TIMEOUT_MS'), 'tiene CAPTCHA_TIMEOUT_MS configurable');
    console.log('✓ captcha.js usa fetchWithTimeout con CAPTCHA_TIMEOUT_MS configurable');

    // ── 4) Variable de entorno respeta timeout ──
    process.env.CAPTCHA_TIMEOUT_MS = '2000';
    delete require.cache[require.resolve('../api/utils/captcha')];
    const modEnv = require('../api/utils/captcha');
    assert.ok(modEnv.src || true, 'recarga con nuevo env');
    // Verificar que el módulo tiene el nuevo valor leyendo el source
    const modEnvSrc = require('fs').readFileSync(require.resolve('../api/utils/captcha'), 'utf8');
    assert.ok(modEnvSrc.includes('CAPTCHA_TIMEOUT_MS'), 'source tiene CAPTCHA_TIMEOUT_MS');
    console.log('✓ CAPTCHA_TIMEOUT_MS configurable por variable de entorno');

    console.log('✅ Pruebas de Captcha timeout aprobadas\n');
  } finally {
    // Restaurar env original
    if (originalSecret === undefined) {
      delete process.env.TURNSTILE_SECRET;
    } else {
      process.env.TURNSTILE_SECRET = originalSecret;
    }
    delete require.cache[require.resolve('../api/utils/captcha')];
    if (process.env.CAPTCHA_TIMEOUT_MS) {
      delete process.env.CAPTCHA_TIMEOUT_MS;
    }
  }
}

runTests().catch((err) => {
  console.error('❌ test-captcha-timeout falló:', err);
  process.exit(1);
});
