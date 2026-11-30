/**
 * api/utils/circuitBreaker.js
 * ─────────────────────────────
 * Circuit breaker para servicios externos (Resend, Mercado Pago, Stripe,
 * Supabase, Google OAuth, etc.).
 *
 * Estados:
 *   - CLOSED:   todo normal, se ejecutan las llamadas.
 *   - OPEN:     se rechazan inmediatamente las llamadas sin ejecutarlas
 *               (evita cascada de fallos cuando un proveedor está caído).
 *   - HALF_OPEN: se permite una sola llamada de prueba; si tiene éxito,
 *                vuelve a CLOSED; si falla, regresa a OPEN.
 *
 * Diseño:
 *   - Puro en lógica de estados; el estado vive en memoria por servicio.
 *   - No muta la entrada: devuelve un objeto resultado nuevo.
 *   - Umbral y tiempo de recuperación configurables por servicio.
 *   - Seguro para concurrencia: los contadores se incrementan de forma
 *     atómica dentro de una sola ejecución async (sin race conditions
 *     relevantes a nivel de un solo proceso de Node).
 *
 * @module circuitBreaker
 */

const DEFAULT_FAILURE_THRESHOLD = 5;
const DEFAULT_RECOVERY_TIMEOUT_MS = 60 * 1000; // 1 minuto

const CLOSED = 'CLOSED';
const OPEN = 'OPEN';
const HALF_OPEN = 'HALF_OPEN';

/**
 * Estado de un circuit breaker por servicio.
 * @typedef {Object} CircuitState
 * @property {string} state - CLOSED | OPEN | HALF_OPEN
 * @property {number} failures - conteo de fallos consecutivos en CLOSED
 * @property {number} lastFailureTime - timestamp del último fallo (ms)
 * @property {number} halfOpenCalls - llamadas permitidas en HALF_OPEN (0 o 1)
 */

/**
 * Crea un estado inicial de circuito cerrado.
 * @returns {CircuitState}
 */
function createInitialState() {
  return {
    state: CLOSED,
    failures: 0,
    lastFailureTime: 0,
    halfOpenCalls: 0
  };
}

/**
 * Registro de circuit breakers por nombre de servicio.
 * @type {Map<string, CircuitState>}
 */
const circuitStates = new Map();

/**
 * Obtiene (o crea) el estado del circuito para un servicio.
 * @param {string} serviceName - nombre del servicio (ej. 'resend', 'mercadopago')
 * @param {Object} [opts]
 * @param {number} [opts.failureThreshold=DEFAULT_FAILURE_THRESHOLD]
 * @param {number} [opts.recoveryTimeoutMs=DEFAULT_RECOVERY_TIMEOUT_MS]
 * @returns {CircuitState}
 */
function getCircuitState(serviceName, opts = {}) {
  if (circuitStates.has(serviceName)) {
    return circuitStates.get(serviceName);
  }
  const state = createInitialState();
  state.failureThreshold = opts.failureThreshold || DEFAULT_FAILURE_THRESHOLD;
  state.recoveryTimeoutMs = opts.recoveryTimeoutMs || DEFAULT_RECOVERY_TIMEOUT_MS;
  circuitStates.set(serviceName, state);
  return state;
}

/**
 * Determina si se debe permitir la ejecución basándose en el estado actual.
 * @param {CircuitState} state
 * @param {number} nowMs
 * @returns {boolean} true si se puede ejecutar, false si el circuito está abierto
 */
function canExecute(state, nowMs) {
  if (state.state === CLOSED) return true;
  if (state.state === OPEN) {
    // ¿Ya pasó el tiempo de recuperación? Pasar a HALF_OPEN para probar.
    if (nowMs - state.lastFailureTime >= state.recoveryTimeoutMs) {
      state.state = HALF_OPEN;
      state.halfOpenCalls = 0;
      return true;
    }
    return false;
  }
  // HALF_OPEN: solo una llamada de prueba
  if (state.halfOpenCalls < 1) {
    state.halfOpenCalls += 1;
    return true;
  }
  return false;
}

/**
 * Registra un éxito en el circuito.
 * @param {CircuitState} state
 */
function onSuccess(state) {
  if (state.state === HALF_OPEN) {
    // La prueba de HALF_OPEN tuvo éxito: cerrar el circuito.
    state.state = CLOSED;
    state.failures = 0;
    state.halfOpenCalls = 0;
  } else if (state.state === CLOSED) {
    // Resetear conteo de fallos tras un éxito.
    state.failures = 0;
  }
  // En OPEN no se debería llegar aquí (canExecute bloquea).
}

/**
 * Registra un fallo en el circuito.
 * @param {CircuitState} state
 * @param {number} nowMs
 */
function onFailure(state, nowMs) {
  state.failures += 1;
  state.lastFailureTime = nowMs;
  if (state.state === HALF_OPEN) {
    // Falló la prueba de recuperación: volver a OPEN.
    state.state = OPEN;
    state.halfOpenCalls = 0;
  } else if (state.state === CLOSED && state.failures >= state.failureThreshold) {
    // Demasiados fallos consecutivos: abrir el circuito.
    state.state = OPEN;
  }
}

/**
 * Ejecuta una función protegida por circuit breaker.
 * @param {string} serviceName - nombre del servicio
 * @param {Function} fn - función async a ejecutar
 * @param {Object} [opts] - opciones de umbral y recuperación
 * @param {number} [opts.nowMs] - reloj inyectable para tests
 * @returns {Promise<{success: boolean, data?: any, error?: any, state: string}>}
 */
async function execute(serviceName, fn, opts = {}) {
  const nowMs = opts.nowMs != null ? Number(opts.nowMs) : Date.now();
  const state = getCircuitState(serviceName, opts);

  if (!canExecute(state, nowMs)) {
    return {
      success: false,
      error: { code: 'CIRCUIT_OPEN', message: `Circuit breaker abierto para '${serviceName}'` },
      state: state.state
    };
  }

  try {
    const data = await fn();
    onSuccess(state);
    return { success: true, data, state: state.state };
  } catch (err) {
    onFailure(state, nowMs);
    return {
      success: false,
      error: err,
      state: state.state
    };
  }
}

/**
 * Fuerza la apertura manual de un circuito (ej. por mantenimiento conocido).
 * @param {string} serviceName
 * @param {number} [nowMs]
 */
function forceOpen(serviceName, nowMs = Date.now()) {
  const state = getCircuitState(serviceName);
  state.state = OPEN;
  state.lastFailureTime = nowMs;
  state.halfOpenCalls = 0;
}

/**
 * Fuerza el cierre manual de un circuito (ej. tras verificar recuperación).
 * @param {string} serviceName
 */
function forceClose(serviceName) {
  const state = getCircuitState(serviceName);
  state.state = CLOSED;
  state.failures = 0;
  state.halfOpenCalls = 0;
}

/**
 * Obtiene un resumen de todos los circuitos (para monitoreo / healthz).
 * @returns {Array<{service: string, state: string, failures: number}>}
 */
function getAllStates() {
  const result = [];
  for (const [serviceName, state] of circuitStates.entries()) {
    result.push({
      service: serviceName,
      state: state.state,
      failures: state.failures
    });
  }
  return result;
}

/**
 * Reinicia todos los circuitos (útil en tests).
 */
function resetAll() {
  circuitStates.clear();
}

module.exports = {
  execute,
  getCircuitState,
  forceOpen,
  forceClose,
  getAllStates,
  resetAll,
  CLOSED,
  OPEN,
  HALF_OPEN,
  DEFAULT_FAILURE_THRESHOLD,
  DEFAULT_RECOVERY_TIMEOUT_MS
};
