#!/usr/bin/env node
/**
 * scripts/validate-env.js
 * ───────────────────────
 * Valida que las variables de entorno críticas estén presentes antes de arrancar.
 *
 * En producción (NODE_ENV=production) las obligatorias fallan el arranque (fail-closed).
 * Las recomendadas solo emiten advertencia (no bloquean).
 *
 * Uso: node scripts/validate-env.js
 *   Se puede llamar al inicio de api/index.js o en el script de arranque.
 */

const path = require('path');

// Cargar .env si existe (local/dev). En Vercel las vars vienen del entorno.
try {
  require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
} catch {
  // dotenv opcional
}

const NODE_ENV = process.env.NODE_ENV || 'development';
const IS_PROD = NODE_ENV === 'production';

const errors = [];
const warnings = [];

// ── Obligatorias SIEMPRE (fail-closed en producción) ────────────────────────
const REQUIRED_ALWAYS = [
  'JWT_SECRET',
  'ADMIN_KEY',
  'ADMIN_TOTP_SECRET',
];

for (const v of REQUIRED_ALWAYS) {
  if (!process.env[v]) {
    const msg = `Variable requerida faltante: ${v}`;
    if (IS_PROD) {
      errors.push(`${msg} (fallo en producción: sin ella no se arranca)`);
    } else {
      warnings.push(`${msg} (usando fallback de dev)`);
    }
  }
}

// ── Obligatorias en PRODUCCIÓN ──────────────────────────────────────────────
const REQUIRED_PROD = [
  'SUPABASE_URL',
  'SUPABASE_SERVICE_ROLE_KEY',
  'RESEND_API_KEY',
  'EMAIL_FROM',
  'CRON_SECRET',
];

for (const v of REQUIRED_PROD) {
  if (!process.env[v]) {
    errors.push(`Variable requerida en producción faltante: ${v}`);
  }
}

// ── Recomendadas (advertencia si faltan) ────────────────────────────────────
const RECOMMENDED = [
  'GROUP_CART_SECRET',
  'SUPABASE_ANON_KEY',
  'VAPID_PUBLIC_KEY',
  'VAPID_PRIVATE_KEY',
  'MERCADOPAGO_ACCESS_TOKEN',
  'GEMINI_API_KEY',
  'GOOGLE_CLIENT_ID',
  'GOOGLE_CLIENT_SECRET',
  'INDEXNOW_KEY',
  'COMPANY_POSTAL_ADDRESS',
];

for (const v of RECOMMENDED) {
  if (!process.env[v]) {
    warnings.push(`Variable recomendada faltante: ${v}`);
  }
}

// ── Validación de formatos ─────────────────────────────────────────────────
if (process.env.ADMIN_PATH && !/^\/[a-z0-9-]{2,64}$/.test(process.env.ADMIN_PATH)) {
  errors.push('ADMIN_PATH debe tener formato /clave (2-64 chars, minusculas, numeros, guiones)');
}

if (process.env.INDEXNOW_KEY && !/^[0-9a-fA-F-]{8,64}$/.test(process.env.INDEXNOW_KEY)) {
  errors.push('INDEXNOW_KEY debe ser UUID o hex con guiones (8-64 chars)');
}

if (process.env.TELEMETRY_RETENTION_DAYS) {
  const d = Number(process.env.TELEMETRY_RETENTION_DAYS);
  if (!Number.isFinite(d) || d < 30 || d > 730) {
    errors.push('TELEMETRY_RETENTION_DAYS debe estar entre 30 y 730');
  }
}

if (process.env.USER_FRESH_TTL_MS && !/^\d+$/.test(process.env.USER_FRESH_TTL_MS)) {
  errors.push('USER_FRESH_TTL_MS debe ser un número entero de ms');
}

// ── Reporte ─────────────────────────────────────────────────────────────────
// validateEnv() solo reporta y devuelve { errors, warnings }: NUNCA hace
// process.exit(). Al ser requerido desde api/index.js, salir ahí mataba el
// proceso antes de crear la app (en Vercel: FUNCTION_INVOCATION_FAILED en
// todo /api/*, /m/* y /r/*, con lo estático andando). El exit vive solo en
// el bloque CLI de abajo (require.main === module), así
// `node scripts/validate-env.js` conserva su semántica de script.
function validateEnv() {
  let hasOutput = false;

  if (warnings.length > 0) {
    hasOutput = true;
    console.log('\n⚠️  Advertencias de entorno:');
    for (const w of warnings) console.log(`   • ${w}`);
  }

  if (errors.length > 0) {
    hasOutput = true;
    console.log('\n❌ Errores de entorno:');
    for (const e of errors) console.log(`   • ${e}`);
  }

  if (!hasOutput) {
    console.log('✅ Variables de entorno OK');
  } else if (errors.length > 0) {
    console.log('\n🛑 Arranque bloqueado por errores de entorno.');
  } else {
    console.log('\n✅ Variables de entorno OK (con advertencias).');
  }

  return { errors: [...errors], warnings: [...warnings] };
}

if (require.main === module) {
  const { errors: cliErrors } = validateEnv();
  process.exit(cliErrors.length > 0 ? 1 : 0);
}

module.exports = { validateEnv };
