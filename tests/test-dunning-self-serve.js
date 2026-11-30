/**
 * tests/test-dunning-self-serve.js
 * ─────────────────────────────────
 * Flujo Dunning Self-Serve (Bloque 3).
 *
 * Valida que el dueño pueda autogestionar la regularización de su suscripción
 * desde el Studio cuando está en past_due (gracia) o expired:
 *  - checkSubscriptionAlerts maneja past_due durante toda la gracia
 *  - El botón "Regularizar Pago" abre el billing modal (data-js-click="openBillingModal")
 *  - startCheckout llama a /api/billing/checkout
 *  - openBillingModal muestra el estado de la suscripción (modalSubState / modalSubDetail)
 *  - Cero atributos on*= en los botones de dunning (CSP-safe)
 *
 * Cero mocks: lectura estática de archivos + verificación de strings.
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const SUBSCRIPTION_JS = path.join(__dirname, '..', 'public', 'js', 'studio', 'subscription.js');
const STUDIO_HTML = path.join(__dirname, '..', 'public', 'studio.html');
const BILLING_JS = path.join(__dirname, '..', 'public', 'js', 'studio', 'billing.js');

async function runTests() {
  console.log('🧪 Iniciando verificación de Flujo Dunning Self-Serve...');

  const subscriptionJs = fs.readFileSync(SUBSCRIPTION_JS, 'utf8');
  const studioHtml = fs.readFileSync(STUDIO_HTML, 'utf8');
  const billingJs = fs.readFileSync(BILLING_JS, 'utf8');

  try {
    // ── 1) checkSubscriptionAlerts existe y maneja past_due ─────────────────
    assert.ok(
      subscriptionJs.includes('export function checkSubscriptionAlerts'),
      'subscription.js exporta checkSubscriptionAlerts'
    );
    assert.ok(
      subscriptionJs.includes("status === 'past_due'"),
      'checkSubscriptionAlerts maneja el estado past_due'
    );
    console.log('✓ checkSubscriptionAlerts maneja past_due');

    // ── 2) La alerta de past_due se muestra durante toda la gracia (no solo últimos 3 días) ───
    assert.ok(
      subscriptionJs.includes('if (daysLeft > 0)'),
      'checkSubscriptionAlerts muestra alerta de past_due durante toda la gracia'
    );
    assert.ok(
      subscriptionJs.includes('Regularizar Pago'),
      'El botón de la alerta dice "Regularizar Pago"'
    );
    console.log('✓ Alerta de past_due se muestra durante toda la gracia con botón "Regularizar Pago"');

    // ── 3) El botón de alerta usa data-js-click="openBillingModal" (CSP-safe) ──
    assert.ok(
      studioHtml.includes('data-js-click="openBillingModal"'),
      'studio.html usa data-js-click="openBillingModal" en el botón de alerta de suscripción'
    );
    const onEventRegex = /\bon(click|change|submit|input|keydown|focus|blur|paste|mouseover|mouseout)\s*=/i;
    assert.ok(
      !onEventRegex.test(studioHtml),
      'studio.html no tiene atributos on*= en el botón de alerta de suscripción'
    );
    console.log('✓ Botón de alerta usa data-js-click="openBillingModal" (CSP-safe)');

    // ── 4) openBillingModal existe y renderiza el estado de suscripción ─────
    assert.ok(
      subscriptionJs.includes('export function openBillingModal') ||
      billingJs.includes('export function openBillingModal'),
      'openBillingModal existe (en subscription.js o billing.js)'
    );
    assert.ok(
      billingJs.includes('modalSubState') &&
      billingJs.includes('modalSubDetail'),
      'openBillingModal renderiza modalSubState y modalSubDetail'
    );
    console.log('✓ openBillingModal renderiza el estado de la suscripción');

    // ── 5) startCheckout llama a /api/billing/checkout ──────────────────────
    assert.ok(
      billingJs.includes("fetch('/api/billing/checkout'"),
      'startCheckout llama a POST /api/billing/checkout'
    );
    assert.ok(
      billingJs.includes('export async function startCheckout'),
      'startCheckout es una función async exportada'
    );
    console.log('✓ startCheckout llama a POST /api/billing/checkout');

    // ── 6) El botón del modal para pagar usa data-js-click (CSP-safe) ───────
    assert.ok(
      studioHtml.includes('data-js-click="startCheckout|'),
      'Los botones de plan en el billing modal usan data-js-click="startCheckout|..."'
    );
    assert.ok(
      !onEventRegex.test(billingJs),
      'billing.js no tiene atributos on*= (usa data-js-click desde el HTML)'
    );
    console.log('✓ Botones de pago en el billing modal usan data-js-click (CSP-safe)');

    // ── 7) El billing modal tiene bloque de cancelación para past_due ──────
    assert.ok(
      billingJs.includes("['active', 'past_due'].includes(sub?.status)"),
      'El bloque de cancelación se muestra para past_due y active'
    );
    console.log('✓ El billing modal permite cancelar desde past_due');

    console.log('✅ Pruebas de Flujo Dunning Self-Serve aprobadas');
  } catch (err) {
    console.error('❌ test-dunning-self-serve falló:', err.message);
    process.exit(1);
  }
}

runTests().catch(err => {
  console.error('❌ test-dunning-self-serve falló:', err);
  process.exit(1);
});
