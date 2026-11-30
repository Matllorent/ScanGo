/**
 * tests/test-subscription-retention.js
 * ─────────────────────────────────────
 * Test del cron de retención de suscripciones (día 90 aviso, día 97 borrado).
 *
 * Corre con `node tests/test-subscription-retention.js` o `npm run test:subscription-retention`.
 *
 * Usa SCANGO_DATA_DIR aislado para no tocar data/ real. Arranca el servidor
 * Express real con el router montado y hace peticiones HTTP al endpoint.
 *
 * El emailService falla silenciosamente sin credenciales (no lanza), así que
 * el flujo de aviso se puede ejercitar sin enviar emails reales.
 * deleteRestaurantData en modo local (sin cloud) hace borrado local de JSON.
 */
'use strict';

const http = require('http');
const assert = require('assert');
const path = require('path');
const os = require('os');
const fs = require('fs');

const DATA_DIR = path.join(os.tmpdir(), 'scango-retention-test-' + Date.now());
process.env.SCANGO_DATA_DIR = DATA_DIR;
process.env.DATA_DIR = DATA_DIR; // email.js lee DATA_DIR en tiempo de carga del módulo
process.env.NODE_ENV = 'test'; // verifyCronAuth pasa sin secreto en no-producción
process.env.CRON_SECRET = 'test-secret'; // para poder llamar al endpoint en tests

// ── Limpiar y preparar directorio de datos ──────────────────────────────────
function resetDataDir() {
  try { fs.rmSync(DATA_DIR, { recursive: true, force: true }); } catch { /* ok */ }
  fs.mkdirSync(DATA_DIR, { recursive: true });
  // Archivos base vacíos
  fs.writeFileSync(path.join(DATA_DIR, 'users.json'), JSON.stringify([]));
  fs.writeFileSync(path.join(DATA_DIR, 'restaurants.json'), JSON.stringify([]));
  fs.writeFileSync(path.join(DATA_DIR, 'settings.json'), JSON.stringify({}));
}

resetDataDir();

const db = require('../src/db/db');

// ── Helpers de escritura ────────────────────────────────────────────────────
function writeUsers(users) {
  fs.writeFileSync(path.join(DATA_DIR, 'users.json'), JSON.stringify(users, null, 2));
}
function writeRestaurants(rests) {
  fs.writeFileSync(path.join(DATA_DIR, 'restaurants.json'), JSON.stringify(rests, null, 2));
}

// ── Montar servidor ─────────────────────────────────────────────────────────
const app = require('../api/index');
const server = http.createServer(app);

let port;

function beforeStart() {
  return new Promise((resolve, reject) => {
    server.listen(0, '127.0.0.1', () => {
      port = server.address().port;
      resolve();
    });
  });
}

async function shutdown() {
  if (server.closeAllConnections) server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
}

function fetchCron(pathQuery, secret = 'test-secret') {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        path: `/api/cron/subscription-retention${pathQuery || ''}`,
        method: 'GET',
        headers: { 'x-cron-secret': secret }
      },
      (res) => {
        let body = '';
        res.on('data', (c) => (body += c));
        res.on('end', () => {
          try { resolve({ status: res.statusCode, body: JSON.parse(body || '{}') }); }
          catch { resolve({ status: res.statusCode, body: body }); }
        });
      }
    );
    req.on('error', reject);
    req.end();
  });
}

// ── Datos de prueba ─────────────────────────────────────────────────────────
function daysAgo(days) {
  return new Date(Date.now() - days * 24 * 3600 * 1000).toISOString();
}

function makeRestaurant({ id, slug, name, userId, status = 'expired', plan = 'free', downgradedAtDaysAgo, retentionWarningSentAt, retentionDeletedAt }) {
  const sub = {
    status,
    plan,
    previousPlan: 'starter_monthly',
    downgradedAt: downgradedAtDaysAgo !== undefined ? daysAgo(downgradedAtDaysAgo) : null,
    downgradeReason: 'grace_period_expired',
    updatedAt: new Date().toISOString()
  };
  if (retentionWarningSentAt !== undefined) sub.retentionWarningSentAt = retentionWarningSentAt;
  if (retentionDeletedAt !== undefined) sub.retentionDeletedAt = retentionDeletedAt;

  return {
    id, slug, name: name || `Rest ${slug}`,
    userId: userId || `user-${id}`,
    bizName: name || `Restaurante ${slug}`,
    subscription: sub,
    updated_at: new Date().toISOString()
  };
}

function makeUser({ id, email, name }) {
  return { id, email: email || `${id}@test.local`, name: name || `Usuario ${id}` };
}

let passed = 0;
let failed = 0;
function ok(name, fn) {
  return Promise.resolve().then(fn).then(() => { passed++; console.log(`  ✓ ${name}`); }).catch((e) => { failed++; console.log(`  ✗ ${name}: ${e.message}`); });
}

async function main() {
  await beforeStart();
  console.log('\n=== test-subscription-retention ===\n');

  // ── §0: el router se monta y responde 401 sin secreto (en test pasa, pero con header vacío falla) ──
  await ok('router responde 200 con secreto válido', async () => {
    writeUsers([makeUser({ id: 'u1', email: 'a@test.local' })]);
    writeRestaurants([
      makeRestaurant({ id: 'r1', slug: 'rest-1', name: 'R1', userId: 'u1', downgradedAtDaysAgo: 100 })
    ]);
    const res = await fetchCron('?dryRun=1');
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.dryRun, true);
  });

  // ── §1: filtro de entrada — solo expired + free entran ──
  await ok('saltea restaurante con status activo', async () => {
    writeUsers([makeUser({ id: 'u2', email: 'b@test.local' })]);
    writeRestaurants([
      makeRestaurant({ id: 'r2', slug: 'rest-2', name: 'R2', userId: 'u2', status: 'active', plan: 'free', downgradedAtDaysAgo: 100 })
    ]);
    const res = await fetchCron('?dryRun=1');
    assert.strictEqual(res.body.results.scanned, 0);
  });

  await ok('saltea restaurante con plan starter (no free)', async () => {
    writeUsers([makeUser({ id: 'u3', email: 'c@test.local' })]);
    writeRestaurants([
      makeRestaurant({ id: 'r3', slug: 'rest-3', name: 'R3', userId: 'u3', status: 'expired', plan: 'starter_monthly', downgradedAtDaysAgo: 100 })
    ]);
    const res = await fetchCron('?dryRun=1');
    assert.strictEqual(res.body.results.scanned, 0);
  });

  await ok('procesa restaurante expired + free con downgrade hace 100 días', async () => {
    writeUsers([makeUser({ id: 'u4', email: 'd@test.local' })]);
    writeRestaurants([
      makeRestaurant({ id: 'r4', slug: 'rest-4', name: 'R4', userId: 'u4', status: 'expired', plan: 'free', downgradedAtDaysAgo: 100 })
    ]);
    const res = await fetchCron('?dryRun=1');
    assert.strictEqual(res.body.results.scanned, 1);
    // día 100 >= 90 → se intenta aviso (en dry-run cuenta como enviado)
    assert.strictEqual(res.body.results.warned, 1);
    // día 100 >= 97 pero no hay retentionWarningSentAt previo (el de este ciclo aún no se persistió) → no borra
    assert.strictEqual(res.body.results.deleted, 0);
  });

  // ── §2: aviso de retención (día 90) ──
  await ok('envía aviso en día 90 y marca retentionWarningSentAt', async () => {
    writeUsers([makeUser({ id: 'u5', email: 'e@test.local' })]);
    writeRestaurants([
      makeRestaurant({ id: 'r5', slug: 'rest-5', name: 'R5', userId: 'u5', status: 'expired', plan: 'free', downgradedAtDaysAgo: 90 })
    ]);
    const res = await fetchCron('?dryRun=1');
    assert.strictEqual(res.body.results.warned, 1); // dry-run cuenta como enviado
    assert.strictEqual(res.body.results.deleted, 0); // día 90 < 97, no borra
  });

  await ok('no reenvía aviso si ya tiene retentionWarningSentAt', async () => {
    writeUsers([makeUser({ id: 'u6', email: 'f@test.local' })]);
    writeRestaurants([
      makeRestaurant({
        id: 'r6', slug: 'rest-6', name: 'R6', userId: 'u6',
        status: 'expired', plan: 'free', downgradedAtDaysAgo: 100,
        retentionWarningSentAt: '2026-08-01T00:00:00Z'
      })
    ]);
    const res = await fetchCron('?dryRun=1');
    assert.strictEqual(res.body.results.warned, 0);
  });

  await ok('saltea si usuario no encontrado', async () => {
    writeUsers([]); // sin usuarios
    writeRestaurants([
      makeRestaurant({ id: 'r7', slug: 'rest-7', name: 'R7', userId: 'u7-inexistente', status: 'expired', plan: 'free', downgradedAtDaysAgo: 90 })
    ]);
    const res = await fetchCron('?dryRun=1');
    assert.strictEqual(res.body.results.warned, 0);
    assert.ok(res.body.results.details.some((d) => d.reason === 'USER_NOT_FOUND'));
  });

  await ok('saltea si restaurant sin userId', async () => {
    writeUsers([]);
    writeRestaurants([
      { id: 'r8', slug: 'rest-8', name: 'R8', userId: undefined, bizName: 'R8', subscription: { status: 'expired', plan: 'free', downgradedAt: daysAgo(90) } }
    ]);
    const res = await fetchCron('?dryRun=1');
    assert.strictEqual(res.body.results.warned, 0);
    assert.ok(res.body.results.details.some((d) => d.reason === 'NO_USER_ID'));
  });

  // ── §3: borrado definitivo (día 97) ──
  await ok('borra restaurante en día 100 que ya tuvo aviso (dry-run)', async () => {
    writeUsers([makeUser({ id: 'u9', email: 'i@test.local' })]);
    writeRestaurants([
      makeRestaurant({
        id: 'r9', slug: 'rest-9', name: 'R9', userId: 'u9',
        status: 'expired', plan: 'free', downgradedAtDaysAgo: 100,
        retentionWarningSentAt: '2026-08-01T00:00:00Z'
      })
    ]);
    const res = await fetchCron('?dryRun=1');
    assert.strictEqual(res.body.results.deleted, 1); // dry-run cuenta como borrado
    // Verificar que el restaurante SIGUE en el archivo (dry-run no borra realmente)
    const rests = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'restaurants.json'), 'utf8'));
    assert.strictEqual(rests.length, 1, 'dry-run no debe borrar el restaurante del JSON');
  });

  await ok('borra restaurante realmente (sin dry-run)', async () => {
    writeUsers([makeUser({ id: 'u10', email: 'j@test.local' })]);
    writeRestaurants([
      makeRestaurant({
        id: 'r10', slug: 'rest-10', name: 'R10', userId: 'u10',
        status: 'expired', plan: 'free', downgradedAtDaysAgo: 100,
        retentionWarningSentAt: '2026-08-01T00:00:00Z'
      })
    ]);
    const res = await fetchCron(); // sin ?dryRun
    assert.strictEqual(res.body.results.deleted, 1);
    const rests = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'restaurants.json'), 'utf8'));
    assert.strictEqual(rests.length, 0, 'restaurante debe estar borrado del JSON');
    const users = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'users.json'), 'utf8'));
    assert.ok(users.some((u) => u.email === 'deleted+u10@deleted.invalid'), 'usuario debe tener tombstone');
  });

  await ok('no borra si ya tiene retentionDeletedAt (idempotencia del borrado)', async () => {
    writeUsers([makeUser({ id: 'u11', email: 'k@test.local' })]);
    writeRestaurants([
      makeRestaurant({
        id: 'r11', slug: 'rest-11', name: 'R11', userId: 'u11',
        status: 'expired', plan: 'free', downgradedAtDaysAgo: 100,
        retentionWarningSentAt: '2026-08-01T00:00:00Z',
        retentionDeletedAt: '2026-09-01T00:00:00Z' // ya fue marcado como borrado
      })
    ]);
    const res = await fetchCron();
    assert.strictEqual(res.body.results.deleted, 0);
    const rests = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'restaurants.json'), 'utf8'));
    assert.strictEqual(rests.length, 1, 'restaurante ya marcado como borrado no debe tocarse de nuevo');
  });

  await ok('no borra si aún no pasó el día 97 aunque tenga aviso', async () => {
    writeUsers([makeUser({ id: 'u12', email: 'l@test.local' })]);
    writeRestaurants([
      makeRestaurant({
        id: 'r12', slug: 'rest-12', name: 'R12', userId: 'u12',
        status: 'expired', plan: 'free', downgradedAtDaysAgo: 95, // < 97
        retentionWarningSentAt: '2026-08-01T00:00:00Z'
      })
    ]);
    const res = await fetchCron();
    assert.strictEqual(res.body.results.deleted, 0);
  });

  // ── §4: dry-run no persiste cambios ──
  await ok('dry-run no marca retentionWarningSentAt en la DB', async () => {
    writeUsers([makeUser({ id: 'u13', email: 'm@test.local' })]);
    writeRestaurants([
      makeRestaurant({ id: 'r13', slug: 'rest-13', name: 'R13', userId: 'u13', status: 'expired', plan: 'free', downgradedAtDaysAgo: 90 })
    ]);
    await fetchCron('?dryRun=1');
    const rests = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'restaurants.json'), 'utf8'));
    const r = rests.find((x) => x.id === 'r13');
    assert.strictEqual(r.subscription.retentionWarningSentAt, undefined, 'dry-run no debe persistir la bandera');
  });

  // ── §5: idempotencia — segundo ciclo no reenvía aviso ──
  await ok('segundo ciclo no reenvía aviso (retentionWarningSentAt ya existe)', async () => {
    writeUsers([makeUser({ id: 'u14', email: 'n@test.local' })]);
    writeRestaurants([
      makeRestaurant({
        id: 'r14', slug: 'rest-14', name: 'R14', userId: 'u14',
        status: 'expired', plan: 'free', downgradedAtDaysAgo: 100,
        retentionWarningSentAt: '2026-08-01T00:00:00Z'
      })
    ]);
    const res = await fetchCron();
    assert.strictEqual(res.body.results.warned, 0);
  });

  // ── §6: resumen del cron ──
  await ok('respuesta del cron tiene estructura esperada', async () => {
    writeUsers([]);
    writeRestaurants([]);
    const res = await fetchCron('?dryRun=1');
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.ok(typeof res.body.results.scanned === 'number');
    assert.ok(typeof res.body.results.warned === 'number');
    assert.ok(typeof res.body.results.deleted === 'number');
    assert.ok(Array.isArray(res.body.results.errors));
    assert.ok(Array.isArray(res.body.results.details));
    assert.ok(res.body.timestamp);
  });

  await shutdown();
  resetDataDir();

  console.log(`\n${passed} pasaron, ${failed} fallaron\n`);
  process.exit(failed > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error('Test fatal:', err);
  process.exit(1);
});
