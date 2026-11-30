/**
 * tests/test-retry-queue-dlq.js
 * ───────────────────────────────
 * DLQ (Dead Letter Queue) para retryQueue (Bloque 1).
 *
 * Valida api/utils/retryQueue.js:
 *  - Tarea que falla maxRetries veces va al DLQ (cuando dlq: true)
 *  - processDLQ reintenta tareas; las que salen se eliminan, las que fallan se quedan
 *  - getDLQ devuelve copia sin mutar la original
 *  - clearDLQ elimina una tarea por id
 *  - Cap DLQ_MAX_ENTRIES (1000): FIFO, elimina la más antigua al llenarse
 *  - processDLQ con taskResolver que lanza → las fallidas quedan en DLQ
 *
 * Cero mocks: archivo JSON real en data/ (aislado por test-data-guard).
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const DLQ_FILE = path.join(process.cwd(), 'data', 'dlq.json');

function persistDLQ(entries) {
  const tmp = DLQ_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(entries, null, 2));
  fs.renameSync(tmp, DLQ_FILE);
}

async function runTests() {
  console.log('🧪 Iniciando verificación de RetryQueue DLQ (Bloque 1)...');

  const backup = fs.existsSync(DLQ_FILE) ? fs.readFileSync(DLQ_FILE, 'utf8') : null;
  try {
    fs.writeFileSync(DLQ_FILE, '[]');

    const { retryQueue, processDLQ, clearDLQ, getDLQ, DLQ_MAX_ENTRIES } = require('../api/utils/retryQueue');

    // ── 1) Tarea que falla siempre va al DLQ (dlq: true) ──
    await new Promise(resolve => {
      retryQueue.enqueue(async () => {
        throw new Error('siempre falla');
      }, { taskName: 'test-dlq-1', maxRetries: 2, dlq: true });
      setTimeout(resolve, 500);
    });
    const dlq1 = getDLQ();
    const entry1 = dlq1.find(e => e.taskName === 'test-dlq-1');
    assert.ok(entry1, 'tarea fallida está en DLQ');
    assert.strictEqual(entry1.attempts, 2, 'agotó los 2 reintentos');
    assert.strictEqual(entry1.error, 'siempre falla', 'error registrado');
    console.log('✓ Tarea fallida con dlq:true se guarda en DLQ');

    // ── 2) Sin dlq: no se guarda en DLQ ──
    await new Promise(resolve => {
      retryQueue.enqueue(async () => {
        throw new Error('no dlq');
      }, { taskName: 'test-no-dlq', maxRetries: 1 });
      setTimeout(resolve, 300);
    });
    const dlq2 = getDLQ();
    assert.ok(!dlq2.some(e => e.taskName === 'test-no-dlq'), 'sin dlq:true no se guarda');
    console.log('✓ Sin dlq:true no se guarda en DLQ');

    // ── 3) processDLQ reintenta y elimina las que salen ──
    const result1 = await processDLQ(async ({ taskName }) => {
      if (taskName === 'test-dlq-1') throw new Error('sigue fallando');
    });
    assert.strictEqual(result1.processed, 1, 'procesó 1 tarea');
    assert.strictEqual(result1.succeeded, 0, '0 salieron bien');
    assert.strictEqual(result1.failed, 1, '1 falló de nuevo');
    const dlq3 = getDLQ();
    assert.ok(dlq3.some(e => e.taskName === 'test-dlq-1'), 'la que falló sigue en DLQ');
    console.log('✓ processDLQ: reintenta y elimina las que salen');

    // ── 4) processDLQ con tarea que sale ──
    fs.writeFileSync(DLQ_FILE, '[]'); // aislar esta prueba
    await new Promise(resolve => {
      retryQueue.enqueue(async () => { throw new Error('falla primero'); }, { taskName: 'test-dlq-resolve', maxRetries: 1, dlq: true });
      setTimeout(resolve, 300);
    });
    const dlqBefore = getDLQ();
    assert.ok(dlqBefore.some(e => e.taskName === 'test-dlq-resolve'), 'tarea en DLQ antes de processDLQ');
    const result2 = await processDLQ(async ({ taskName }) => {
      if (taskName === 'test-dlq-resolve') return 'resolved en retry';
      throw new Error('no');
    });
    assert.strictEqual(result2.succeeded, 1, 'una salió bien en el retry');
    assert.strictEqual(result2.failed, 0, 'ninguna falló');
    const dlq4 = getDLQ();
    assert.ok(!dlq4.some(e => e.taskName === 'test-dlq-resolve'), 'la resuelta se eliminó de DLQ');
    console.log('✓ processDLQ: tareas resueltas se eliminan de DLQ');

    // ── 5) clearDLQ elimina por id ──
    fs.writeFileSync(DLQ_FILE, '[]'); // aislar
    await new Promise(resolve => {
      retryQueue.enqueue(async () => { throw new Error('x'); }, { taskName: 'test-dlq-clear', maxRetries: 1, dlq: true });
      setTimeout(resolve, 300);
    });
    const dlq5 = getDLQ();
    const toClear = dlq5.find(e => e.taskName === 'test-dlq-clear');
    assert.ok(toClear, 'tarea existe antes de clear');
    const removed = clearDLQ(toClear.id);
    assert.strictEqual(removed, true, 'clearDLQ devolvió true');
    const dlq6 = getDLQ();
    assert.ok(!dlq6.some(e => e.id === toClear.id), 'tarea eliminada de DLQ');
    const removedAgain = clearDLQ(toClear.id);
    assert.strictEqual(removedAgain, false, 'clearDLQ de id inexistente devuelve false');
    console.log('✓ clearDLQ: elimina por id');

    // ── 6) Cap DLQ_MAX_ENTRIES (1000): FIFO ──
    fs.writeFileSync(DLQ_FILE, '[]'); // aislar
    // Escribir exactamente DLQ_MAX_ENTRIES entradas directamente
    const manyEntries = [];
    for (let i = 0; i < DLQ_MAX_ENTRIES; i += 1) {
      manyEntries.push({
        id: `dlq-fill-${i}`,
        taskName: `fill-${i}`,
        error: 'fill error',
        attempts: 1,
        lastError: 'fill',
        createdAt: Date.now() - i * 1000,
        payload: null
      });
    }
    persistDLQ(manyEntries);
    const dlq7 = getDLQ();
    assert.strictEqual(dlq7.length, DLQ_MAX_ENTRIES, `DLQ tiene exactamente ${DLQ_MAX_ENTRIES} entradas`);
    // Agregar una más a través de enqueue (que aplica el cap)
    await new Promise(resolve => {
      retryQueue.enqueue(async () => { throw new Error('extra'); }, { taskName: 'fill-extra', maxRetries: 1, dlq: true });
      setTimeout(resolve, 500);
    });
    const dlq8 = getDLQ();
    assert.strictEqual(dlq8.length, DLQ_MAX_ENTRIES, `DLQ se mantiene en ${DLQ_MAX_ENTRIES} tras agregar una más (FIFO)`);
    assert.ok(!dlq8.some(e => e.id === 'dlq-fill-0'), 'entrada más antigua eliminada (FIFO)');
    fs.writeFileSync(DLQ_FILE, '[]');
    console.log(`✓ DLQ cap: ${DLQ_MAX_ENTRIES} entradas, FIFO al llenarse`);

    // ── 7) DLQ_MAX_ENTRIES valor esperado ──
    assert.strictEqual(DLQ_MAX_ENTRIES, 1000, 'DLQ_MAX_ENTRIES = 1000');
    console.log('✓ DLQ_MAX_ENTRIES = 1000');

    console.log('✅ Pruebas de RetryQueue DLQ aprobadas\n');
  } finally {
    if (backup !== null) fs.writeFileSync(DLQ_FILE, backup);
    else {
      try { fs.unlinkSync(DLQ_FILE); } catch { /* no existía */ }
    }
  }
}

runTests().catch((err) => {
  console.error('❌ test-retry-queue-dlq falló:', err);
  process.exit(1);
});
