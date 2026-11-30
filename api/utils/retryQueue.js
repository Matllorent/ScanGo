const fs = require('fs');
const path = require('path');
const logger = require('./logger');

/**
 * Exponential Backoff with Full Jitter algorithm
 * @param {number} attempt - Current retry count (0-indexed)
 * @param {number} [baseDelay=200] - Base delay in ms
 * @param {number} [maxDelay=5000] - Max delay cap in ms
 * @returns {number} Delay in milliseconds
 */
function calculateBackoffWithJitter(attempt, baseDelay = 200, maxDelay = 5000) {
  const exponential = Math.min(maxDelay, baseDelay * Math.pow(2, attempt));
  // Full Jitter: random between 0 and exponential delay
  const jitter = Math.random() * exponential;
  return Math.floor(jitter);
}

const DLQ_FILE = path.join(process.env.DATA_DIR || path.join(process.cwd(), 'data'), 'dlq.json');
const DLQ_MAX_ENTRIES = 1000;

/**
 * Carga la DLQ desde el archivo local.
 * @returns {Array<{id: string, taskName: string, error: string, attempts: number, lastError: string, createdAt: number, payload: any}>}
 */
function loadDLQ() {
  try {
    const raw = fs.readFileSync(DLQ_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/**
 * Persiste la DLQ (temp-file + rename atómico).
 * @param {Array} entries
 */
function persistDLQ(entries) {
  try {
    fs.mkdirSync(path.dirname(DLQ_FILE), { recursive: true });
    const tmp = DLQ_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(entries, null, 2));
    fs.renameSync(tmp, DLQ_FILE);
  } catch (e) {
    logger.warn('[DLQ] persist fail:', e.message);
  }
}

/**
 * Async Retry Task Queue with Exponential Backoff + Jitter
 * Runs tasks asynchronously in background so external API delays never block client HTTP responses.
 */
class RetryQueue {
  /**
   * Enqueue a background task for resilient execution with retries
   * @param {() => Promise<any>} taskFn - Async function to execute
   * @param {object} [options]
   * @param {number} [options.maxRetries=3] - Maximum retry attempts
   * @param {string} [options.taskName='background_task'] - Label for logging
   * @param {boolean} [options.dlq=false] - If true, permanently failed tasks go to the Dead Letter Queue
   */
  enqueue(taskFn, options = {}) {
    const maxRetries = options.maxRetries || 3;
    const taskName = options.taskName || 'background_task';
    const useDlq = options.dlq === true;

    // Execute in background asynchronously (fire-and-forget for HTTP response)
    setImmediate(async () => {
      let attempt = 0;
      while (attempt < maxRetries) {
        try {
          await taskFn();
          logger.info(`Background task succeeded`, { taskName, attempt: attempt + 1 });
          return;
        } catch (err) {
          attempt++;
          logger.warn(`Background task failed (Attempt ${attempt}/${maxRetries})`, {
            taskName,
            error: err.message
          });

          if (attempt < maxRetries) {
            const delay = calculateBackoffWithJitter(attempt);
            await new Promise(resolve => setTimeout(resolve, delay));
          } else {
            const errorInfo = {
              id: 'dlq_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8),
              taskName,
              error: err.message || String(err),
              attempts: attempt,
              lastError: err.stack || err.message || String(err),
              createdAt: Date.now(),
              payload: null
            };

            if (useDlq) {
              try {
                const entries = loadDLQ();
                if (entries.length >= DLQ_MAX_ENTRIES) {
                  entries.shift(); // FIFO: eliminar la más antigua
                }
                entries.push(errorInfo);
                persistDLQ(entries);
              } catch (dlqErr) {
                logger.warn('[DLQ] could not persist failed task:', dlqErr.message);
              }
            }

            logger.error(`Background task permanently failed after ${maxRetries} retries`, {
              taskName,
              stack: err.stack,
              dlq: useDlq
            });
          }
        }
      }
    });
  }

  /**
   * Obtiene todas las tareas en la DLQ (copia, no muta la original).
   * @returns {Array}
   */
  getDLQ() {
    return [...loadDLQ()];
  }

  /**
   * Procesa (reintenta) todas las tareas en la DLQ. Las que sigan fallando
   * se quedan en la DLQ; las que salen se eliminan.
   * @param {Function} taskResolver - función que recibe {taskName, payload} y devuelve Promise
   * @returns {{processed: number, succeeded: number, failed: number}}
   */
  async processDLQ(taskResolver) {
    if (typeof taskResolver !== 'function') {
      throw new Error('processDLQ requiere una función taskResolver');
    }
    const entries = loadDLQ();
    const remaining = [];
    let succeeded = 0;
    let failed = 0;

    for (const entry of entries) {
      try {
        await taskResolver({ taskName: entry.taskName, payload: entry.payload });
        succeeded += 1;
      } catch (err) {
        failed += 1;
        remaining.push(entry);
      }
    }

    if (remaining.length !== entries.length) {
      persistDLQ(remaining);
    }

    return {
      processed: entries.length,
      succeeded,
      failed
    };
  }

  /**
   * Elimina una tarea de la DLQ por su id.
   * @param {string} id
   * @returns {boolean} true si se eliminó
   */
  clearDLQ(id) {
    const entries = loadDLQ();
    const idx = entries.findIndex(e => e.id === id);
    if (idx === -1) return false;
    entries.splice(idx, 1);
    persistDLQ(entries);
    return true;
  }
}

const retryQueue = new RetryQueue();

module.exports = {
  retryQueue,
  calculateBackoffWithJitter,
  getDLQ: retryQueue.getDLQ.bind(retryQueue),
  processDLQ: retryQueue.processDLQ.bind(retryQueue),
  clearDLQ: retryQueue.clearDLQ.bind(retryQueue),
  DLQ_MAX_ENTRIES
};
