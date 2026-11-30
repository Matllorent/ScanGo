/**
 * tests/test-zero-cls.js
 * ────────────────────────
 * Zero-CLS (Cumulative Layout Shift) & Aspect-Ratio Locking.
 *
 * Valida que las imágenes y contenedores del menú público tengan dimensiones
 * reservadas (aspect-ratio o width/height) para evitar saltos de layout al
 * cargar, tanto en el HTML estático como en las imágenes inyectadas por JS.
 *
 * Requisitos del Bloque 2:
 *  - category-hero-img tiene aspect-ratio definido (CSS)
 *  - dish-thumb tiene aspect-ratio o width+height definidos (CSS)
 *  - Las <img> en menu.html tienen width y height atributos (HTML estático)
 *  - Las imágenes inyectadas por JS (renderSingleDishCard, renderChefSpecials)
 *    tienen style="aspect-ratio:16/9"
 *
 * Cero mocks: lectura estática de archivos CSS/HTML + verificación de strings
 * en módulos JS.
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const CSS_PATH = path.join(__dirname, '..', 'public', 'css', 'menu.css');
const HTML_PATH = path.join(__dirname, '..', 'public', 'menu.html');
const RENDER_PATH = path.join(__dirname, '..', 'public', 'js', 'menu', 'menuRender.js');

async function runTests() {
  console.log('🧪 Iniciando verificación de Zero-CLS / Aspect-Ratio Locking...');

  const css = fs.readFileSync(CSS_PATH, 'utf8');
  const html = fs.readFileSync(HTML_PATH, 'utf8');
  const renderJs = fs.readFileSync(RENDER_PATH, 'utf8');

  try {
    // ── 1) category-hero-img tiene aspect-ratio ─────────────────────────────
    assert.ok(
      css.includes('.category-hero-img {') && css.includes('aspect-ratio: 16 / 9;'),
      '.category-hero-img debe tener aspect-ratio: 16/9 en CSS'
    );
    console.log('✓ .category-hero-img tiene aspect-ratio: 16/9 en CSS');

    // ── 2) dish-thumb tiene aspect-ratio o width+height ─────────────────────
    assert.ok(
      css.includes('.dish-thumb {') &&
      css.includes('aspect-ratio: 1 / 1;'),
      '.dish-thumb debe tener aspect-ratio: 1/1 en CSS'
    );
    console.log('✓ .dish-thumb tiene aspect-ratio: 1/1 en CSS');

    // ── 3) Imágenes en HTML estático tienen width y height ──────────────────
    const imgTags = html.match(/<img[^>]*>/g) || [];
    for (const tag of imgTags) {
      const hasWidth = /\bwidth\s*=\s*["'][^"']+["']/.test(tag);
      const hasHeight = /\bheight\s*=\s*["'][^"']+["']/.test(tag);
      assert.ok(
        hasWidth && hasHeight,
        `Todas las <img> en HTML estático deben tener width y height: ${tag.slice(0, 80)}`
      );
    }
    if (imgTags.length > 0) {
      console.log(`✓ ${imgTags.length} <img> en HTML estático tienen width y height`);
    } else {
      console.log('ℹ No hay <img> en HTML estático (las imágenes se inyectan por JS)');
    }

    // ── 4) Imágenes inyectadas por JS tienen aspect-ratio ───────────────────
    // renderSingleDishCard (línea ~492)
    assert.ok(
      renderJs.includes('style="aspect-ratio:16/9"'),
      'renderSingleDishCard inyecta <img> con aspect-ratio:16/9'
    );
    console.log('✓ renderSingleDishCard inyecta <img> con aspect-ratio:16/9');

    // renderChefSpecials (línea ~173)
    const chefSpecialImgMatch = renderJs.match(/class="chef-special-thumb"[^>]*>/);
    assert.ok(chefSpecialImgMatch, 'renderChefSpecials usa class chef-special-thumb en <img>');
    assert.ok(
      chefSpecialImgMatch[0].includes('aspect-ratio:16/9'),
      'chef-special-thumb tiene aspect-ratio:16/9'
    );
    console.log('✓ renderChefSpecials inyecta <img> con aspect-ratio:16/9');

    // ── 5) Skeleton-grid existe en HTML ─────────────────────────────────────
    assert.ok(
      html.includes('skeleton-grid'),
      'HTML estático tiene .skeleton-grid para carga sin saltos'
    );
    console.log('✓ HTML estático tiene .skeleton-grid');

    // ── 6) Skeleton-card tiene dimensiones fijas (CSS) ──────────────────────
    assert.ok(
      css.includes('.skeleton-card {') &&
      css.includes('width: 76px') &&
      css.includes('height: 76px'),
      '.skeleton-thumb tiene dimensiones fijas (76x76) en CSS'
    );
    console.log('✓ .skeleton-thumb tiene dimensiones fijas en CSS');

    console.log('✅ Pruebas de Zero-CLS / Aspect-Ratio Locking aprobadas');
  } catch (err) {
    console.error('❌ test-zero-cls falló:', err.message);
    process.exit(1);
  }
}

runTests().catch(err => {
  console.error('❌ test-zero-cls falló:', err);
  process.exit(1);
});
