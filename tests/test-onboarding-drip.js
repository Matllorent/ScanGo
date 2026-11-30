/**
 * tests/test-onboarding-drip.js
 * ─────────────────────────────
 * Onboarding Drip secuencial (Bloque 3).
 *
 * Valida api/utils/onboardingDrip.js (módulo puro, cero I/O):
 *  - ONBOARDING_DRIP_STEPS: 4 pasos, ordenados por daysAfter (0,1,3,7)
 *  - daysSince: cálculo correcto de días transcurridos
 *  - isDripStepDue: paso due cuando pasan los días requeridos
 *  - getPendingDripSteps: pasos pendientes según días + condiciones
 *  - getNextDripStep: primer paso pendiente
 *  - buildDripEmail: construye email con el template correcto
 *  - isBrandComplete / hasEnoughDishes: condiciones de los pasos
 *  - Paso 1 se salta si hay logo/portada; paso 2 se salta si hay 3+ platos
 *  - Cero mutación de la entrada
 *  - Reloj inyectable (nowMs) para tests deterministas
 *
 * Cero mocks: módulo puro importable directamente en Node.
 */
const assert = require('assert');

const {
  ONBOARDING_DRIP_STEPS,
  DAY_WELCOME,
  DAY_PROFILE,
  DAY_DISHES,
  DAY_PUBLISH,
  DISHES_MIN_FOR_PUBLISH,
  daysSince,
  isDripStepDue,
  getPendingDripSteps,
  getNextDripStep,
  buildDripEmail,
  isBrandComplete,
  hasEnoughDishes,
  dishHasPhoto,
  countDishes
} = require('../api/utils/onboardingDrip');

const NOW = Date.now();
const ONE_DAY = 24 * 60 * 60 * 1000;

function isoDaysAgo(n) {
  return new Date(NOW - n * ONE_DAY).toISOString();
}

async function runTests() {
  console.log('🧪 Iniciando verificación de Onboarding Drip (Bloque 3)...');

  // ── 1) Estructura de los pasos ────────────────────────────────────────────
  assert.strictEqual(ONBOARDING_DRIP_STEPS.length, 4, '4 pasos en el drip');
  const ids = ONBOARDING_DRIP_STEPS.map((s) => s.id);
  assert.deepStrictEqual(ids, ['welcome', 'profile', 'dishes', 'publish'], 'ids en orden');
  assert.strictEqual(ONBOARDING_DRIP_STEPS[0].daysAfter, DAY_WELCOME, 'día 0: bienvenida');
  assert.strictEqual(ONBOARDING_DRIP_STEPS[1].daysAfter, DAY_PROFILE, 'día 1: perfil');
  assert.strictEqual(ONBOARDING_DRIP_STEPS[2].daysAfter, DAY_DISHES, 'día 3: platos');
  assert.strictEqual(ONBOARDING_DRIP_STEPS[3].daysAfter, DAY_PUBLISH, 'día 7: publicar');
  assert.strictEqual(DISHES_MIN_FOR_PUBLISH, 3, 'mínimo 3 platos para publicar');
  console.log('✓ 1) Estructura de los 4 pasos');

  // ── 2) daysSince ─────────────────────────────────────────────────────────
  assert.strictEqual(daysSince(isoDaysAgo(0), NOW), 0, 'mismo día: 0 días');
  assert.strictEqual(daysSince(isoDaysAgo(1), NOW), 1, 'ayer: 1 día');
  assert.strictEqual(daysSince(isoDaysAgo(7), NOW), 7, 'hace una semana: 7 días');
  assert.strictEqual(daysSince(null, NOW), null, 'null → null');
  assert.strictEqual(daysSince('', NOW), null, 'string vacío → null');
  assert.strictEqual(daysSince('no-es-una-fecha', NOW), null, 'basura → null');
  console.log('✓ 2) daysSince');

  // ── 3) isDripStepDue ─────────────────────────────────────────────────────
  const welcomeStep = ONBOARDING_DRIP_STEPS[0];
  const profileStep = ONBOARDING_DRIP_STEPS[1];
  const dishesStep = ONBOARDING_DRIP_STEPS[2];
  const publishStep = ONBOARDING_DRIP_STEPS[3];

  assert.ok(isDripStepDue(welcomeStep, isoDaysAgo(0), NOW), 'welcome due en día 0');
  assert.ok(!isDripStepDue(profileStep, isoDaysAgo(0), NOW), 'profile NO due en día 0');
  assert.ok(isDripStepDue(profileStep, isoDaysAgo(1), NOW), 'profile due en día 1');
  assert.ok(!isDripStepDue(dishesStep, isoDaysAgo(2), NOW), 'dishes NO due en día 2');
  assert.ok(isDripStepDue(dishesStep, isoDaysAgo(3), NOW), 'dishes due en día 3');
  assert.ok(!isDripStepDue(publishStep, isoDaysAgo(6), NOW), 'publish NO due en día 6');
  assert.ok(isDripStepDue(publishStep, isoDaysAgo(7), NOW), 'publish due en día 7');
  console.log('✓ 3) isDripStepDue');

  // ── 4) getPendingDripSteps - día 0: solo welcome ─────────────────────────
  const restEmpty = { name: 'Mi Local', dishes: [] };
  const p0 = getPendingDripSteps(restEmpty, isoDaysAgo(0), NOW);
  assert.strictEqual(p0.length, 1, 'día 0: solo welcome pendiente');
  assert.strictEqual(p0[0].step.id, 'welcome', 'el paso es welcome');
  assert.strictEqual(p0[0].daysSinceRegistered, 0, 'días transcurridos: 0');
  console.log('✓ 4) getPendingDripSteps día 0');

  // ── 5) getPendingDripSteps - día 1: welcome + profile ────────────────────
  const p1 = getPendingDripSteps(restEmpty, isoDaysAgo(1), NOW);
  assert.strictEqual(p1.length, 2, 'día 1: welcome + profile pendientes');
  assert.strictEqual(p1[0].step.id, 'welcome', 'primero welcome');
  assert.strictEqual(p1[1].step.id, 'profile', 'segundo profile');
  console.log('✓ 5) getPendingDripSteps día 1');

  // ── 6) Paso 1 salta si hay logo o portada ────────────────────────────────
  const restWithLogo = { name: 'Con Logo', logoUrl: 'https://x.com/logo.png', dishes: [] };
  const pWithLogo = getPendingDripSteps(restWithLogo, isoDaysAgo(1), NOW);
  const hasProfile = pWithLogo.some((p) => p.step.id === 'profile');
  assert.ok(!hasProfile, 'con logo: profile NO está pendiente');

  const restWithBanner = { name: 'Con Banner', bannerUrl: 'https://x.com/banner.png', dishes: [] };
  const pWithBanner = getPendingDripSteps(restWithBanner, isoDaysAgo(1), NOW);
  const hasProfile2 = pWithBanner.some((p) => p.step.id === 'profile');
  assert.ok(!hasProfile2, 'con banner: profile NO está pendiente');
  console.log('✓ 6) Paso 1 salta con logo/portada');

  // ── 7) Paso 2 salta si hay 3+ platos ─────────────────────────────────────
  const restWithDishes = {
    name: 'Con Platos',
    dishes: [
      { id: 'd1', name: 'Plato 1' },
      { id: 'd2', name: 'Plato 2' },
      { id: 'd3', name: 'Plato 3' }
    ]
  };
  const pWithDishes = getPendingDripSteps(restWithDishes, isoDaysAgo(3), NOW);
  const hasDishes = pWithDishes.some((p) => p.step.id === 'dishes');
  assert.ok(!hasDishes, 'con 3 platos: dishes NO está pendiente');

  const restWith2Dishes = { name: 'Con 2 Platos', dishes: [{ id: 'd1' }, { id: 'd2' }] };
  const pWith2Dishes = getPendingDripSteps(restWith2Dishes, isoDaysAgo(3), NOW);
  const hasDishes2 = pWith2Dishes.some((p) => p.step.id === 'dishes');
  assert.ok(hasDishes2, 'con 2 platos: dishes SÍ está pendiente');
  console.log('✓ 7) Paso 2 salta con 3+ platos');

  // ── 8) Día 7: todos los pasos pendientes (menos los cumplidos) ───────────
  const p7 = getPendingDripSteps(restEmpty, isoDaysAgo(7), NOW);
  assert.strictEqual(p7.length, 4, 'día 7: los 4 pasos pendientes (restaurante vacío)');
  console.log('✓ 8) getPendingDripSteps día 7');

  // ── 9) getNextDripStep ───────────────────────────────────────────────────
  const next0 = getNextDripStep(restEmpty, isoDaysAgo(0), NOW);
  assert.strictEqual(next0.step.id, 'welcome', 'día 0: next es welcome');

  const next1 = getNextDripStep(restEmpty, isoDaysAgo(1), NOW);
  assert.strictEqual(next1.step.id, 'welcome', 'día 1: next es welcome (primero en orden)');

  const nextNone = getNextDripStep(restEmpty, isoDaysAgo(100), NOW);
  // welcome siempre aparece (día 0, condition siempre true). El dedup en
  // emailService evita el reenvío real.
  assert.strictEqual(nextNone.step.id, 'welcome', 'día 100: next es welcome');

  // Día 7 con restaurante vacío: welcome + profile + dishes + publish
  const p7Empty = getPendingDripSteps(restEmpty, isoDaysAgo(7), NOW);
  assert.strictEqual(p7Empty.length, 4, 'día 7: los 4 pasos pendientes (restaurante vacío)');
  console.log('✓ 8) getPendingDripSteps día 7');

  // Día 7 con restaurante completo (logo + 3+ platos): solo welcome + publish
  // (profile y dishes se saltan por condición)
  const restFull = {
    name: 'Completo',
    logoUrl: 'https://x.com/logo.png',
    dishes: [{ id: 'd1' }, { id: 'd2' }, { id: 'd3' }, { id: 'd4' }]
  };
  const p7Full = getPendingDripSteps(restFull, isoDaysAgo(7), NOW);
  const p7FullIds = p7Full.map((p) => p.step.id);
  assert.ok(p7FullIds.includes('welcome'), 'completo: welcome sigue pendiente');
  assert.ok(p7FullIds.includes('publish'), 'completo: publish pendiente');
  assert.ok(!p7FullIds.includes('profile'), 'completo: profile salta (tiene logo)');
  assert.ok(!p7FullIds.includes('dishes'), 'completo: dishes salta (tiene 3+ platos)');

  // getNextDripStep para restaurante completo: welcome es el primero
  const nextFull = getNextDripStep(restFull, isoDaysAgo(100), NOW);
  assert.strictEqual(nextFull.step.id, 'welcome', 'completo: next es welcome (dedup evita reenvío)');
  console.log('✓ 9) getNextDripStep');

  // ── 10) buildDripEmail ───────────────────────────────────────────────────
  const emailWelcome = buildDripEmail(welcomeStep, restEmpty, { to: 'user@test.com' });
  assert.ok(emailWelcome, 'welcome email construido');
  assert.ok(emailWelcome.subject.includes('ScanGo'), 'welcome subject tiene ScanGo');
  assert.ok(emailWelcome.html, 'welcome tiene html');
  assert.ok(emailWelcome.text, 'welcome tiene text');
  assert.ok(emailWelcome.from, 'welcome tiene from');

  const emailProfile = buildDripEmail(profileStep, restEmpty, { to: 'user@test.com' });
  assert.ok(emailProfile, 'profile email construido');
  assert.ok(emailProfile.subject.includes('Día 1'), 'profile subject tiene Día 1');

  const emailDishes = buildDripEmail(dishesStep, restEmpty, { to: 'user@test.com' });
  assert.ok(emailDishes, 'dishes email construido');
  assert.ok(emailDishes.subject.includes('Día 3'), 'dishes subject tiene Día 3');

  const emailPublish = buildDripEmail(publishStep, restEmpty, { to: 'user@test.com' });
  assert.ok(emailPublish, 'publish email construido');
  assert.ok(emailPublish.subject.includes('Día 7'), 'publish subject tiene Día 7');

  // Template inexistente → null
  const bogusStep = { ...welcomeStep, template: 'noExiste' };
  assert.strictEqual(buildDripEmail(bogusStep, restEmpty, { to: 'user@test.com' }), null, 'template inexistente → null');
  console.log('✓ 10) buildDripEmail');

  // ── 11) isBrandComplete / hasEnoughDishes / dishHasPhoto / countDishes ─
  assert.ok(isBrandComplete({ logoUrl: 'x' }), 'logoUrl → marca completa');
  assert.ok(isBrandComplete({ bannerUrl: 'x' }), 'bannerUrl → marca completa');
  assert.ok(!isBrandComplete({}), 'sin logo/banner → marca incompleta');
  assert.ok(!isBrandComplete(null), 'null → marca incompleta');

  assert.ok(hasEnoughDishes({ dishes: [{}, {}, {}] }), '3 platos → suficientes');
  assert.ok(!hasEnoughDishes({ dishes: [{}, {}] }), '2 platos → insuficientes');
  assert.ok(!hasEnoughDishes({}), 'sin platos → insuficientes');

  assert.ok(dishHasPhoto({ photoUrl: 'x' }), 'photoUrl → tiene foto');
  assert.ok(dishHasPhoto({ imageUrl: 'x' }), 'imageUrl → tiene foto');
  assert.ok(dishHasPhoto({ image: 'x' }), 'image → tiene foto');
  assert.ok(dishHasPhoto({ photo: 'x' }), 'photo → tiene foto');
  assert.ok(!dishHasPhoto({}), 'sin campos → sin foto');
  assert.ok(!dishHasPhoto(null), 'null → sin foto');

  assert.strictEqual(countDishes({ dishes: [1, 2, 3] }), 3, 'cuenta 3 platos');
  assert.strictEqual(countDishes({}), 0, 'sin platos → 0');
  assert.strictEqual(countDishes(null), 0, 'null → 0');
  console.log('✓ 11) isBrandComplete / hasEnoughDishes / dishHasPhoto / countDishes');

  // ── 12) Cero mutación de la entrada ──────────────────────────────────────
  const restBefore = JSON.parse(JSON.stringify(restEmpty));
  getPendingDripSteps(restEmpty, isoDaysAgo(1), NOW);
  assert.deepStrictEqual(restEmpty, restBefore, 'getPendingDripSteps no muta el restaurante');
  console.log('✓ 12) Cero mutación de la entrada');

  console.log('✅ Onboarding Drip: todas las aserciones pasaron\n');
}

runTests().catch((err) => {
  console.error('❌ test-onboarding-drip falló:', err);
  process.exit(1);
});
