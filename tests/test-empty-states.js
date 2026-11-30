/**
 * tests/test-empty-states.js
 * ────────────────────────────
 * Empty States accionables: pantallas vacías con guía clara y acción directa.
 *
 * Valida que cada estado vacío del menú público tenga:
 *  - Un título descriptivo
 *  - Una descripción útil
 *  - Un botón de acción directa (con data-js-click para CSP-safe)
 *
 * Requisitos del Bloque 2:
 *  - "Sin platos en la carta" tiene botón de acción
 *  - "Sin resultados para búsqueda" tiene botón de acción
 *  - "Sección sin platos disponibles" tiene botón de acción
 *  - "Sin platos con los filtros seleccionados" tiene botón de acción
 *
 * Requisitos del Bloque 3 (Empty states del Studio):
 *  - Staff vacío tiene botón "Agregar primer mozo"
 *  - Reservas día vacío tiene botón "Ver todas las reservas"
 *  - Preview vacío tiene botón "Ir a Mi Local"
 *  - Grupos de modificadores vacío tiene botón "Crear grupo de modificadores"
 *  - Cero atributos on*= en los nuevos botones (CSP-safe)
 *
 * Cero mocks: lectura estática de archivos + verificación de strings.
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const RENDER_PATH = path.join(__dirname, '..', 'public', 'js', 'menu', 'menuRender.js');
const STUDIO_HTML = path.join(__dirname, '..', 'public', 'studio.html');
const MODIFIER_GROUPS = path.join(__dirname, '..', 'public', 'js', 'studio', 'modifierGroups.js');

async function runTests() {
  console.log('🧪 Iniciando verificación de Empty States accionables...');

  const renderJs = fs.readFileSync(RENDER_PATH, 'utf8');
  const studioHtml = fs.readFileSync(STUDIO_HTML, 'utf8');
  const modifierGroupsJs = fs.readFileSync(MODIFIER_GROUPS, 'utf8');

  try {
    // ── 1) Empty state: sin platos en la carta ──────────────────────────────
    assert.ok(
      renderJs.includes('Aún no hay platos en la carta'),
      'Empty state "sin platos en la carta" existe'
    );
    assert.ok(
      renderJs.includes('Ver todas las categorías') &&
      renderJs.includes('data-js-click="selectCategory|ALL"'),
      'Empty state "sin platos" tiene botón de acción con data-js-click'
    );
    console.log('✓ Empty state "sin platos en la carta" tiene botón "Ver todas las categorías"');

    // ── 2) Empty state: búsqueda sin resultados ─────────────────────────────
    assert.ok(
      renderJs.includes('Sin resultados para "'),
      'Empty state "sin resultados para búsqueda" existe'
    );
    assert.ok(
      renderJs.includes('Limpiar búsqueda') &&
      renderJs.includes('data-js-click="clearSearchFilter"'),
      'Empty state "búsqueda sin resultados" tiene botón de acción'
    );
    console.log('✓ Empty state "búsqueda sin resultados" tiene botón "Limpiar búsqueda"');

    // ── 3) Empty state: sección sin platos disponibles ──────────────────────
    assert.ok(
      renderJs.includes('Sección sin platos disponibles'),
      'Empty state "sección sin platos disponibles" existe'
    );
    assert.ok(
      renderJs.includes('Ver todos los platos') &&
      renderJs.includes('data-js-click="selectCategory|ALL"'),
      'Empty state "sección sin platos" tiene botón de acción'
    );
    console.log('✓ Empty state "sección sin platos disponibles" tiene botón "Ver todos los platos"');

    // ── 4) Empty state: filtros sin resultados ──────────────────────────────
    assert.ok(
      renderJs.includes('Sin platos con los filtros seleccionados'),
      'Empty state "filtros sin resultados" existe'
    );
    assert.ok(
      renderJs.includes('Restablecer filtros') &&
      renderJs.includes('data-js-click="selectDietFilter|ALL"'),
      'Empty state "filtros sin resultados" tiene botón de acción'
    );
    console.log('✓ Empty state "filtros sin resultados" tiene botón "Restablecer filtros"');

    // ── 5) Studio: staff vacío tiene botón de acción ────────────────────────
    assert.ok(
      studioHtml.includes('Todavía no cargaste a nadie del equipo'),
      'Empty state "staff vacío" existe'
    );
    assert.ok(
      studioHtml.includes('Agregar primer mozo') &&
      studioHtml.includes('data-js-click="openStaffCreateModal"'),
      'Empty state "staff vacío" tiene botón "Agregar primer mozo" con data-js-click'
    );
    console.log('✓ Studio: empty state "staff vacío" tiene botón "Agregar primer mozo"');

    // ── 6) Studio: reservas día vacío tiene botón de acción ─────────────────
    assert.ok(
      studioHtml.includes('Sin reservas para este día'),
      'Empty state "reservas día vacío" existe'
    );
    assert.ok(
      studioHtml.includes('Ver todas las reservas') &&
      studioHtml.includes('data-js-click="switchTab|reservas"'),
      'Empty state "reservas día vacío" tiene botón de acción'
    );
    console.log('✓ Studio: empty state "reservas día vacío" tiene botón "Ver todas las reservas"');

    // ── 7) Studio: preview vacío tiene botón de acción ──────────────────────
    assert.ok(
      studioHtml.includes('Tu carta todavía no tiene dirección'),
      'Empty state "preview vacío" existe'
    );
    assert.ok(
      studioHtml.includes('Ir a Mi Local') &&
      studioHtml.includes('data-js-click="switchTab|local"'),
      'Empty state "preview vacío" tiene botón de acción'
    );
    console.log('✓ Studio: empty state "preview vacío" tiene botón "Ir a Mi Local"');

    // ── 8) Studio: grupos de modificadores vacío tiene botón de acción ──────
    assert.ok(
      modifierGroupsJs.includes('Todavía no hay grupos') ||
      modifierGroupsJs.includes('Creá grupos reutilizables'),
      'Empty state "grupos de modificadores vacío" existe'
    );
    assert.ok(
      modifierGroupsJs.includes('Crear grupo de modificadores') &&
      modifierGroupsJs.includes('data-js-click="openModifierGroupManager"'),
      'Empty state "grupos de modificadores vacío" tiene botón de acción'
    );
    console.log('✓ Studio: empty state "grupos de modificadores vacío" tiene botón "Crear grupo de modificadores"');

    // ── 9) Cero atributos on*= en los nuevos botones (CSP-safe) ─────────────
    const onEventRegex = /\bon(click|change|submit|input|keydown|focus|blur|paste|mouseover|mouseout)\s*=/i;
    assert.ok(
      !onEventRegex.test(studioHtml),
      'studio.html no tiene atributos on*= en los nuevos botones de empty state'
    );
    assert.ok(
      !onEventRegex.test(modifierGroupsJs),
      'modifierGroups.js no tiene atributos on*= en los nuevos botones de empty state'
    );
    console.log('✓ Cero atributos on*= en los nuevos botones de empty state (CSP-safe)');

    console.log('✅ Pruebas de Empty States accionables aprobadas');
  } catch (err) {
    console.error('❌ test-empty-states falló:', err.message);
    process.exit(1);
  }
}

runTests().catch(err => {
  console.error('❌ test-empty-states falló:', err);
  process.exit(1);
});
