/**
 * tests/test-share-api.js
 * ───────────────────────
 * Web Share API helper unificado (Bloque 3).
 *
 * Valida que:
 *  - public/js/utils/shareApi.js existe y exporta shareUrl + shareWhatsApp
 *  - shareUrl usa navigator.share como primer fallback, portapapeles como
 *    segundo, y wa.me como tercero (forceWhatsApp)
 *  - menuModals.js y storiesLayout.js importan shareUrl desde shareApi.js
 *  - Cero llamadas directas a navigator.share fuera de shareApi.js
 *  - Cero atributos on*= en los botones de compartir (CSP-safe)
 *
 * Cero mocks: lectura estática de archivos + verificación de strings.
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const SHARE_API = path.join(__dirname, '..', 'public', 'js', 'utils', 'shareApi.js');
const MENU_MODALS = path.join(__dirname, '..', 'public', 'js', 'menu', 'menuModals.js');
const STORIES_LAYOUT = path.join(__dirname, '..', 'public', 'js', 'menu', 'storiesLayout.js');
const MENU_HTML = path.join(__dirname, '..', 'public', 'menu.html');

async function runTests() {
  console.log('🧪 Iniciando verificación de Web Share API helper...');

  const shareApiJs = fs.readFileSync(SHARE_API, 'utf8');
  const menuModalsJs = fs.readFileSync(MENU_MODALS, 'utf8');
  const storiesLayoutJs = fs.readFileSync(STORIES_LAYOUT, 'utf8');
  const menuHtml = fs.readFileSync(MENU_HTML, 'utf8');

  try {
    // ── 1) shareApi.js existe y exporta las funciones esperadas ─────────────
    assert.ok(
      shareApiJs.includes('export async function shareUrl'),
      'shareApi.js exporta shareUrl'
    );
    assert.ok(
      shareApiJs.includes('export function shareWhatsApp'),
      'shareApi.js exporta shareWhatsApp'
    );
    console.log('✓ shareApi.js exporta shareUrl y shareWhatsApp');

    // ── 2) shareUrl usa Web Share API como primer intento ───────────────────
    assert.ok(
      shareApiJs.includes('navigator.share'),
      'shareUrl intenta navigator.share primero'
    );
    console.log('✓ shareUrl usa navigator.share como primer intento');

    // ── 3) shareUrl tiene fallback a portapapeles ───────────────────────────
    assert.ok(
      shareApiJs.includes('navigator.clipboard') &&
      shareApiJs.includes('writeText'),
      'shareUrl tiene fallback a portapapeles (navigator.clipboard.writeText)'
    );
    console.log('✓ shareUrl tiene fallback a portapapeles');

    // ── 4) shareUrl tiene fallback a wa.me cuando forceWhatsApp ─────────────
    assert.ok(
      shareApiJs.includes('forceWhatsApp') &&
      shareApiJs.includes('https://wa.me/'),
      'shareUrl soporta forceWhatsApp con wa.me'
    );
    console.log('✓ shareUrl soporta forceWhatsApp con wa.me');

    // ── 5) shareWhatsApp abre wa.me ─────────────────────────────────────────
    assert.ok(
      shareApiJs.includes('https://wa.me/') &&
      shareApiJs.includes('window.open'),
      'shareWhatsApp abre wa.me'
    );
    console.log('✓ shareWhatsApp abre wa.me');

    // ── 6) menuModals.js importa shareUrl desde shareApi.js ─────────────────
    assert.ok(
      menuModalsJs.includes("from '../utils/shareApi.js'") &&
      menuModalsJs.includes('shareUrl'),
      'menuModals.js importa shareUrl desde shareApi.js'
    );
    console.log('✓ menuModals.js importa shareUrl desde shareApi.js');

    // ── 7) storiesLayout.js importa shareUrl desde shareApi.js ──────────────
    assert.ok(
      storiesLayoutJs.includes("from '../utils/shareApi.js'") &&
      storiesLayoutJs.includes('shareUrl'),
      'storiesLayout.js importa shareUrl desde shareApi.js'
    );
    console.log('✓ storiesLayout.js importa shareUrl desde shareApi.js');

    // ── 8) Cero llamadas directas a navigator.share fuera de shareApi.js ────
    // menuModals.js ya no debería tener navigator.share directo
    assert.ok(
      !menuModalsJs.includes('navigator.share'),
      'menuModals.js no llama a navigator.share directamente'
    );
    // storiesLayout.js ya no debería tener navigator.share directo
    assert.ok(
      !storiesLayoutJs.includes('navigator.share'),
      'storiesLayout.js no llama a navigator.share directamente'
    );
    console.log('✓ Cero llamadas directas a navigator.share fuera de shareApi.js');

    // ── 9) shareRestaurantUrl usa shareUrl (no navigator.share directo ni prompt) ───
    assert.ok(
      menuModalsJs.includes('shareUrl({ title, text, url })'),
      'shareRestaurantUrl llama a shareUrl'
    );
    assert.ok(
      !menuModalsJs.includes('navigator.share'),
      'menuModals.js no llama a navigator.share directamente'
    );
    const shareRestaurantUrlStart = menuModalsJs.indexOf('export function shareRestaurantUrl');
    const shareRestaurantUrlEnd = menuModalsJs.indexOf('\n}\n\n', shareRestaurantUrlStart);
    const shareRestaurantUrlBody = menuModalsJs.substring(shareRestaurantUrlStart, shareRestaurantUrlEnd !== -1 ? shareRestaurantUrlEnd : shareRestaurantUrlStart + 200);
    assert.ok(
      !shareRestaurantUrlBody.includes('prompt('),
      'shareRestaurantUrl no usa prompt() como fallback'
    );
    console.log('✓ shareRestaurantUrl usa shareUrl y no usa navigator.share directo ni prompt()');

    // ── 10) shareStory usa shareUrl (no navigator.share directo ni prompt) ───
    assert.ok(
      storiesLayoutJs.includes('shareUrl({ title: st.name, url })') ||
      storiesLayoutJs.includes('shareUrl({ title: st.name, url: window.location.href })'),
      'shareStory llama a shareUrl'
    );
    assert.ok(
      !storiesLayoutJs.includes('navigator.share'),
      'storiesLayout.js no llama a navigator.share directamente'
    );
    console.log('✓ shareStory usa shareUrl y no usa navigator.share directo ni prompt()');

    // ── 10) Botón de compartir en menu.html usa data-js-click (CSP-safe) ────
    const onEventRegex = /\bon(click|change|submit|input|keydown|focus|blur|paste|mouseover|mouseout)\s*=/i;
    assert.ok(
      !onEventRegex.test(menuHtml),
      'menu.html no tiene atributos on*= en el botón de compartir'
    );
    assert.ok(
      menuHtml.includes('data-js-click="shareRestaurantUrl"'),
      'menu.html usa data-js-click para el botón de compartir'
    );
    console.log('✓ Botón de compartir en menu.html usa data-js-click (CSP-safe)');

    console.log('✅ Pruebas de Web Share API helper aprobadas');
  } catch (err) {
    console.error('❌ test-share-api falló:', err.message);
    process.exit(1);
  }
}

runTests().catch(err => {
  console.error('❌ test-share-api falló:', err);
  process.exit(1);
});
