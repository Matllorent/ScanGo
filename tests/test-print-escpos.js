/**
 * tests/test-print-escpos.js
 * Fidelidad de impresión — builder puro ESC/POS (Bloque 4).
 * Valida public/js/studio/escposTicket.js (módulo puro, cero I/O).
 * Cero mocks: módulos puros importables en Node.
 */
const assert = require('assert');

const {
  buildEscPosTicketOps,
  ESCPOS_TICKET_COLUMNS,
  sanitizeEscPosText
} = require('../public/js/studio/escposTicket.js');
const { applyOps } = require('../public/js/print/webusbPrinter.js');

async function runTests() {
  console.log('🧪 Iniciando verificación de fidelidad de impresión ESC/POS (Bloque 4)...');
  assert.strictEqual(ESCPOS_TICKET_COLUMNS, 42, '42 columnas');
  assert.strictEqual(sanitizeEscPosText('ñáú'), 'ñáú', 'latin-1 pasa');
  assert.strictEqual(sanitizeEscPosText('✓✓✓'), 'OKOKOK', '✓ → OK');
  assert.strictEqual(sanitizeEscPosText('● ● ●'), '* * *', '● → * (espacios preservados)');
  assert.strictEqual(sanitizeEscPosText('—'), '-', 'em-dash → guion');
  assert.strictEqual(sanitizeEscPosText("“Hola”"), '"Hola"', 'comillas tipográficas → rectas');
  assert.strictEqual(sanitizeEscPosText(''), '', 'vacío → vacío');
  assert.strictEqual(sanitizeEscPosText(null), '', 'null → vacío');
  assert.strictEqual(sanitizeEscPosText('🔔'), '*', '🔔 → *');
  console.log('✓ sanitizeEscPosText');

  const order = {
    id: 'ord_abc123', status: 'preparing', currency: '$',
    customer_name: 'Juan Pérez', table_number: '5',
    created_at: '2026-10-24T19:30:00-03:00', total: 1250,
    items_snapshot: [
      { name: 'Milanesa napolitana', quantity: 2, price: 540 },
      { name: 'Flan con dulce de leche', quantity: 1, price: 260, note: 'Sin crema' },
    ]
  };
  const meta = { restaurantName: 'La Trattoria del Puerto', currency: '$' };
  const ops = buildEscPosTicketOps(order, meta);
  assert.ok(Array.isArray(ops), 'array de operaciones');
  assert.ok(ops.length > 10, 'muchas operaciones');
  assert.strictEqual(ops[0].t, 'init', 'empieza con init');
  assert.ok(ops.find(o => o.t === 'line' && o.v.includes('La Trattoria')), 'restaurante');
  assert.ok(ops.find(o => o.t === 'line' && o.v.includes('TICKET DE COCINA')), 'TICKET DE COCINA');
  assert.ok(ops.find(o => o.t === 'line' && o.v.includes('Cliente: Juan Pérez')), 'cliente');
  assert.ok(ops.find(o => o.t === 'line' && o.v.includes('Mesa: 5')), 'mesa');
  assert.ok(ops.find(o => o.t === 'line' && o.v.includes('2x Milanesa napolitana')), 'ítem qty');
  assert.ok(ops.find(o => o.t === 'line' && o.v.includes('> Sin crema')), 'nota');
  const totalLine = ops.find(o => o.t === 'line' && o.v.includes('TOTAL:'));
  assert.ok(totalLine, 'TOTAL');
  assert.ok(totalLine.v.includes('$ 1250.00'), 'total formato');
  const lastOps = ops.slice(-2);
  assert.strictEqual(lastOps[0].t, 'feed', 'feed');
  assert.strictEqual(lastOps[1].t, 'cut', 'cut');
  console.log('✓ buildEscPosTicketOps completo');

  const emptyOrder = { id: 'ord_empty', status: 'pending', items_snapshot: [], total: 0 };
  const emptyOps = buildEscPosTicketOps(emptyOrder, meta);
  assert.ok(emptyOps.find(o => o.t === 'line' && o.v.includes('Sin detalle de items')), 'vacío');
  console.log('✓ pedido vacío');

  const noTableOrder = { id: 'ord_nt', status: 'ready', currency: '$', customer_name: 'Ana', items_snapshot: [{ name: 'Empanada', quantity: 3 }], total: 900 };
  const noTableOps = buildEscPosTicketOps(noTableOrder, meta);
  const hasMesa = noTableOps.some(o => o.t === 'line' && o.v.includes('Mesa:'));
  assert.ok(!hasMesa, 'sin mesa no Mesa:');
  console.log('✓ sin mesa');

  class FakeEncoder {
    constructor() { this.ops = []; }
    initialize() { this.ops.push('init'); }
    align(v) { this.ops.push('align:' + v); }
    bold(v) { this.ops.push('bold:' + v); }
    size(v) { this.ops.push('size:' + v); }
    line(v) { this.ops.push('line:' + v); }
    rule() { this.ops.push('rule'); }
    newline(v) { this.ops.push('feed:' + v); }
    cut(v) { this.ops.push('cut:' + v); }
    encode() { return new Uint8Array([1, 2, 3]); }
    codepage() {}
  }
  const enc = new FakeEncoder();
  const testOps = [{ t: 'init' }, { t: 'align', v: 'center' }, { t: 'bold', v: true }, { t: 'line', v: 'Hola' }, { t: 'rule' }, { t: 'feed', v: 2 }, { t: 'cut', v: 'partial' }];
  applyOps(enc, testOps);
  assert.ok(enc.ops.includes('init'), 'init');
  assert.ok(enc.ops.includes('align:center'), 'align');
  assert.ok(enc.ops.includes('bold:true'), 'bold');
  assert.ok(enc.ops.includes('line:Hola'), 'line');
  assert.ok(enc.ops.includes('rule'), 'rule');
  assert.ok(enc.ops.includes('feed:2'), 'feed');
  assert.ok(enc.ops.includes('cut:partial'), 'cut');
  console.log('✓ applyOps');

  const orderBefore = JSON.parse(JSON.stringify(order));
  buildEscPosTicketOps(order, meta);
  assert.deepStrictEqual(order, orderBefore, 'no muta');
  console.log('✓ cero mutación');

  console.log('✅ Pruebas ESC/POS aprobadas\n');
}

runTests().catch((err) => {
  console.error('❌ falló:', err);
  process.exit(1);
});