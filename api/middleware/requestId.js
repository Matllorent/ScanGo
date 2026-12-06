const crypto = require('crypto');
const { latencyTracker } = require('../utils/latencyTracker');

/**
 * Request Tracing Middleware
 * Assigns a unique X-Request-ID header to every incoming HTTP request for trace correlation.
 * El requestId actual también se expone vía getCurrentRequestId() para poder propagarlo
 * a llamadas HTTP salientes (mercadopago, stripe, resend, etc.) como header X-Request-ID.
 */
let currentRequestId = null;

function requestIdMiddleware(req, res, next) {
  try {
    const existingId = req.headers['x-request-id'] || req.headers['x-correlation-id'];
    const requestId = existingId || (crypto.randomUUID ? crypto.randomUUID() : 'req_' + Date.now() + '_' + Math.random().toString(36).substr(2, 8));

    req.requestId = requestId;
    currentRequestId = requestId;
    res.setHeader('X-Request-ID', requestId);

    // Reloj monótono de CPU: insensible a saltos NTP/leap seconds del reloj de pared
    const startHr = process.hrtime.bigint();

    // Log response completion
    res.on('finish', () => {
      try {
        const elapsedNs = process.hrtime.bigint() - startHr;
        const responseTime = Math.max(0, Math.round(Number(elapsedNs) / 1e6));
        const logger = require('../utils/logger');
        const rawPath = req.originalUrl || req.url || '';
        const cleanPath = String(rawPath).split('?')[0];
        const slug = req.params && typeof req.params.slug === 'string' ? req.params.slug : undefined;
        logger.info('HTTP Request', {
          requestId,
          method: req.method,
          path: cleanPath,
          statusCode: res.statusCode,
          responseTime,
          ...(slug ? { slug } : {})
        });
        latencyTracker.record(req.path || req.url, responseTime);
      } catch {
        // Silenciar errores de logging para no afectar la respuesta
      }
    });

    next();
  } catch (e) {
    console.error('[RequestId] Error:', e.message);
    next();
  }
}

function getCurrentRequestId() {
  return currentRequestId;
}

module.exports = requestIdMiddleware;
module.exports.getCurrentRequestId = getCurrentRequestId;
