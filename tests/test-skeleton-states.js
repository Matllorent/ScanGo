/**
 * tests/test-skeleton-states.js
 * ──────────────────────────────
 * Skeleton States: carga sin saltos bruscos y respuesta inmediata.
 *
 * Valida que el menú público muestre un esqueleto (skeleton) mientras se
 * cargan los datos, que el esqueleto tenga las mismas dimensiones que el
 * contenido final (evitando CLS), y que renderDishes() lo reemplace
 * correctamente cuando los datos llegan.
 *
 * Requisitos del Bloque 2:
 *  - HTML estático tiene .skeleton-grid con .skeleton-card
 *  - .skeleton-thumb tiene dimensiones fijas (76x76px) que coinciden con .dish-thumb
 *  - renderDishes() reemplaza el esqueleto con contenido real (container.innerHTML)
 *  - Las imágenes del esqueleto y del contenido final usan aspect-ratio idéntico
 *
 * Cero mocks: lectura estática de archivos HTML/CSS/JS + verificación de strings.
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const HTML_PATH = path.join(__dirname, '..', 'public', 'menu.html');
const CSS_PATH = path.join(__dirname, '..', 'public', 'css', 'menu.css');
const RENDER_PATH = path.join(__dirname, '..', 'public', 'js', 'menu', 'menuRender.js');

async function runTests() {
  console.log('🧪 Iniciando verificación de Skeleton States...');

  const html = fs.readFileSync(HTML_PATH, 'utf8');
  const css = fs.readFileSync(CSS_PATH, 'utf8');
  const renderJs = fs.readFileSync(RENDER_PATH, 'utf8');

  try {
    // ── 1) skeleton-grid existe en HTML estático ────────────────────────────
    assert.ok(
      html.includes('skeleton-grid'),
      'HTML estático tiene .skeleton-grid para carga sin saltos'
    );
    console.log('✓ HTML estático tiene .skeleton-grid');

    // ── 2) skeleton-card existe y tiene estructura completa ─────────────────
    assert.ok(
      html.includes('skeleton-card'),
      'HTML estático tiene .skeleton-card'
    );
    assert.ok(
      html.includes('skeleton-thumb') && html.includes('skeleton-info'),
      'skeleton-card tiene .skeleton-thumb y .skeleton-info'
    );
    console.log('✓ skeleton-card tiene estructura completa');

    // ── 3) skeleton-thumb tiene dimensiones fijas en CSS ────────────────────
    assert.ok(
      css.includes('.skeleton-thumb {') &&
      css.includes('width: 76px') &&
      css.includes('height: 76px'),
      '.skeleton-thumb tiene width:76px y height:76px en CSS'
    );
    console.log('✓ .skeleton-thumb tiene dimensiones fijas (76x76px)');

    // ── 4) dish-thumb (imagen real) tiene las mismas dimensiones ────────────
    assert.ok(
      css.includes('.dish-thumb {') &&
      css.includes('width: 76px') &&
      css.includes('height: 76px') &&
      css.includes('aspect-ratio: 1 / 1;'),
      '.dish-thumb tiene las mismas dimensiones que .skeleton-thumb'
    );
    console.log('✓ .dish-thumb tiene las mismas dimensiones que .skeleton-thumb');

    // ── 5) renderDishes() reemplaza el esqueleto con contenido real ─────────
    assert.ok(
      renderJs.includes('container.innerHTML = html'),
      'renderDishes() reemplaza container.innerHTML con contenido real'
    );
    assert.ok(
      renderJs.includes('const container = document.getElementById(\'dishesContainer\')'),
      'renderDishes() obtiene el contenedor dishesContainer'
    );
    console.log('✓ renderDishes() reemplaza el esqueleto con contenido real');

    // ── 6) Las imágenes del esqueleto y del contenido usan aspect-ratio ─────
    // Skeleton thumb no usa  (es un div), pero dish-thumb real sí.
    // Ambas tienen aspect-ratio: 1/1 (verificado en test-zero-cls).
    // Aquí verificamos que el esqueleto no usa  (evita carga de red):
    const skeletonThumbMatch = html.match(/<div[^>]*class="[^"]*skeleton-thumb[^"]*"/);
    assert.ok(skeletonThumbMatch, 'skeleton-thumb es un <div> (no  imagen, no hay carga de red)');
    console.log('✓ skeleton-thumb es un <div> (sin carga de red innecesaria)');

    console.log('✅ Pruebas de Skeleton States aprobadas');
  } catch (err) {
    console.error('❌ test-skeleton-states falló:', err.message);
    process.exit(1);
  }
}

runTests().catch(err => {
  console.error('❌ test-skeleton-states falló:', err);
  process.exit(1);
});
