/**
 * scripts/regen-theme-controls-css.js
 * ───────────────────────────────────
 * Genera la región de reglas CSS de temas claros dentro de
 * `public/css/menu.css`, desde las listas canónicas del manifest
 * (`LIGHT_SURFACE_THEME_IDS` / `HELADERIA_LIGHT_THEME_IDS` en
 * `api/utils/themeManifest.js`).
 *
 * ¿Por qué? Esas listas `:is(...)` (barra de controles clara, inputs de
 * modal claros, slogan/categoría de heladerías claras) existían copiadas a
 * mano en 3 lugares de menu.css: un Tema nuevo o un olvido derivaba en
 * silencio. Ahora el manifest es la única fuente y `test-theme-manifest`
 * exige paridad byte a byte (mismo patrón que el espejo ESM).
 *
 * Uso: node scripts/regen-theme-controls-css.js
 * Verificar: npm run test:theme-manifest
 */
const fs = require('fs');
const path = require('path');
const manifest = require('../api/utils/themeManifest');

const TARGET = path.resolve(__dirname, '..', 'public', 'css', 'menu.css');
const MARK_START = '/* [generated:theme-light-rules]';
const MARK_END = '/* [/generated:theme-light-rules]';

const isList = (ids) => `:is(${ids.map((id) => `.theme-${id}`).join(', ')})`;

/** Contenido EXACTO de la región generada (sin los marcadores). */
function buildGeneratedBlock() {
  const light = manifest.LIGHT_SURFACE_THEME_IDS;
  const heladoLight = manifest.HELADERIA_LIGHT_THEME_IDS;
  const L = isList(light);
  const H = isList(heladoLight);
  return [
    '    /* Pulido (contraste medido): en las heladerías CLARAS el slogan y los',
    '       títulos de categoría heredaban el --chalk-gold brillante (≈1.6–3.7:1 sobre',
    '       fondos casi blancos, texto deslavado). La tinta de acento oscurecida',
    '       (--chalk-gold-ink, 4.5–9:1) es el color correcto para texto sobre',
    '       superficie clara; las oscuras (cioccolato/mora/neon-sunset) quedan fuera. */',
    `    body${H} .restaurant-slogan,`,
    `    body${H} .category-title {`,
    '      color: var(--chalk-gold-ink);',
    '    }',
    '    /* Fruta-viva: su gold-ink llega a 3.6:1 y var(--chalk-muted) adentro del',
    '       header resuelve al rescoped claro (#CBD5E0, invisible): literal. */',
    '    body.theme-helado-fruta-viva .restaurant-slogan { color: #6B4A3A; }',
    '    body.theme-helado-fruta-viva .dish-price { color: #C94E0A; }',
    '',
    '    /* Pulido (visto en navegador): la losa sticky base es casi negra SIEMPRE',
    '       (rgba(21,29,26,.96)). En estos temas CLAROS sin rescope propio quedaba',
    '       un rectángulo negro sobre el fondo marfil y las etiquetas de historias',
    '       (--chalk-muted oscura) caían sobre negro, ilegibles. Patrón nordico/',
    '       burger/veggie/ticket: la barra va en la superficie del tema. Va después',
    '       de la base de controles y antes de los layouts: en neon/minimalist',
    '       manda el layout en el wrapper (empate de especificidad, gana el orden). */',
    `    body${L} .controls-wrapper {`,
    '      background: color-mix(in srgb, var(--surface-card) 94%, transparent);',
    '    }',
    `    body${L} .controls-wrapper .search-box {`,
    '      background: var(--surface-card);',
    '      color: var(--chalk-white);',
    '    }',
    `    body${L} .controls-wrapper .search-box::placeholder {`,
    '      color: var(--chalk-dim);',
    '    }',
    '',
    '    /* Pulido (visto en navegador): los inputs del modal nacen oscuros',
    '       (#0E1412). Los temas tratados los rescopen uno por uno (nordico,',
    '       football: "el textarea quedaba negro verdoso sobre el modal"); faltaba',
    '       en estos temas claros, donde se veía un rectángulo negro sobre el',
    '       modal blanco. Misma lista clara de arriba. */',
    `    body${L} .modal-box .form-input,`,
    `    body${L} .modal-box .form-select,`,
    `    body${L} .modal-box .form-textarea {`,
    '      background: var(--surface-card);',
    '      color: var(--chalk-white);',
    '      border-color: var(--border-chalk);',
    '    }',
    `    body${L} .modal-box .form-input::placeholder,`,
    `    body${L} .modal-box .form-textarea::placeholder {`,
    '      color: var(--chalk-dim);',
    '    }',
    ''
  ].join('\n');
}

function replaceRegion(cssText) {
  const startIdx = cssText.indexOf(MARK_START);
  const endIdx = cssText.indexOf(MARK_END);
  if (startIdx < 0 || endIdx < 0 || endIdx < startIdx) {
    throw new Error(`Marcadores ${MARK_START} … ${MARK_END} ausentes o desordenados en menu.css`);
  }
  const startLineEnd = cssText.indexOf('\n', startIdx);
  const endLineStart = cssText.lastIndexOf('\n', endIdx) + 1;
  return cssText.slice(0, startLineEnd + 1) + buildGeneratedBlock() + cssText.slice(endLineStart);
}

function main() {
  const cssText = fs.readFileSync(TARGET, 'utf8');
  const next = replaceRegion(cssText);
  if (next === cssText) {
    console.log('✓ Región de temas claros ya estaba sincronizada con el manifest (sin cambios)');
    return;
  }
  fs.writeFileSync(TARGET, next, 'utf8');
  console.log('✓ Región [generated:theme-light-rules] regenerada en public/css/menu.css — correr npm run test:theme-manifest');
}

if (require.main === module) main();

module.exports = { TARGET, MARK_START, MARK_END, buildGeneratedBlock, replaceRegion };
