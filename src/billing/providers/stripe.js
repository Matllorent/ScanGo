const crypto = require('crypto');
const { fetchWithTimeout } = require('../../../api/utils/fetchWithTimeout');
const { getCurrentRequestId } = require('../../../api/middleware/requestId');
const { execute: cbExecute } = require('../../../api/utils/circuitBreaker');

// Eventos de reembolso/disputa perdida de Stripe → la suscripción deja de
// estar paga: el orchestrator la lleva a past_due (menú pausado tras gracia),
// alineado con Mercado Pago (rawStatus refunded → past_due) y Lemon.
const REFUND_EVENT_TYPES = new Set([
  'charge.refunded',
  'refund.created',
  'refund.updated',
  'invoice.refunded',
  'charge.dispute.funds_withdrawn'
]);

const stripeProvider = {
  name: 'stripe',

  REFUND_EVENT_TYPES,

  verifyWebhookSignature(rawBody, signatureHeader, secret) {
    if (!secret || !signatureHeader) return false;
    try {
      const parts = signatureHeader.split(',');
      const timestampPart = parts.find(p => p.startsWith('t='));
      const sigPart = parts.find(p => p.startsWith('v1='));
      if (!timestampPart || !sigPart) return false;

      const timestamp = timestampPart.split('=')[1];
      const sig = sigPart.split('=')[1];
      const payload = timestamp + '.' + rawBody;

      const expectedSig = crypto.createHmac('sha256', secret).update(payload).digest('hex');
      if (Buffer.from(sig, 'utf8').length !== Buffer.from(expectedSig, 'utf8').length) return false;
      return crypto.timingSafeEqual(Buffer.from(sig, 'utf8'), Buffer.from(expectedSig, 'utf8'));
    } catch (e) {
      return false;
    }
  },

  /**
   * Crea una Checkout Session real vía API y devuelve su URL hosted.
   * `priceId` viene del orquestador (STRIPE_PRICE_<PLAN> o STRIPE_PRICE_<PERIOD>).
   * @returns {Promise<string|null>}
   */
  async createCheckoutUrl({ priceId, customerEmail, restaurantId, planId, successUrl, cancelUrl }) {
    const secretKey = process.env.STRIPE_SECRET_KEY;
    if (!secretKey || !priceId) return null;

    const body = new URLSearchParams({
      mode: 'subscription',
      success_url: successUrl,
      cancel_url: cancelUrl,
      line_items: JSON.stringify([{ price: priceId, quantity: 1 }]),
      client_reference_id: restaurantId || '',
      'metadata[restaurant_id]': restaurantId || '',
      'metadata[plan_id]': planId || ''
    });
    if (customerEmail) body.set('customer_email', customerEmail);

    const cbResult = await cbExecute('stripe', async () => {
      return await fetchWithTimeout('https://api.stripe.com/v1/checkout/sessions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${secretKey}`,
          'Content-Type': 'application/x-www-form-urlencoded',
          'X-Request-ID': getCurrentRequestId() || ''
        },
        body: body.toString()
      });
    });

    if (!cbResult.success) {
      const err = cbResult.error || new Error('Circuit breaker abierto');
      return null;
    }

    const res = cbResult.data;

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error((data.error && data.error.message) || `Stripe devolvió ${res.status} al crear el checkout`);
    }
    return data.url || null;
  },

  parseWebhookPayload(event) {
    const eventId = event.id || ('evt_' + Date.now());
    const eventType = event.type;
    const dataObj = (event.data && event.data.object) || {};

    const restaurantId = dataObj.client_reference_id 
      || (dataObj.metadata && dataObj.metadata.restaurant_id) 
      || null;
    const planId = (dataObj.metadata && dataObj.metadata.plan_id) || null;

    let normalizedStatus = 'active';
    if (eventType === 'invoice.payment_failed') normalizedStatus = 'past_due';
    else if (eventType === 'customer.subscription.deleted') normalizedStatus = 'canceled';
    else if (REFUND_EVENT_TYPES.has(eventType)) normalizedStatus = 'past_due';
    else if (dataObj.status === 'trialing') normalizedStatus = 'trialing';
    else if (dataObj.status === 'past_due' || dataObj.status === 'unpaid') normalizedStatus = 'past_due';

    const renewsAt = dataObj.current_period_end 
      ? new Date(dataObj.current_period_end * 1000).toISOString()
      : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

    // Stripe firma eventos con `created` (segundos unix) — timestamp
    // autoritativo para el guard de recency del orchestrator.
    const eventCreatedAt = event.created
      ? new Date(event.created * 1000).toISOString()
      : null;

    return {
      eventId,
      eventName: eventType,
      restaurantId,
      plan: planId,
      status: normalizedStatus,
      rawStatus: dataObj.status,
      customerEmail: dataObj.customer_email || (dataObj.customer_details && dataObj.customer_details.email),
      eventCreatedAt,
      renewsAt,
      provider: 'stripe'
    };
  }
};

module.exports = stripeProvider;
