/**
 * tests/test-theme-manifest.js — Suite 52
 * ─────────────────────────────────────────────────────────────────────────────
 * Paridad del MANIFEST del motor de plantillas (api/utils/themeManifest.js)
 * con sus tres consumidores + units de las piezas puras nuevas:
 *
 *   1. Manifest canónico: capacidades coherentes por morfología (10 layouts).
 *   2. Helpers de resolución: imageMode/menuSizing nunca cuele un combo que
 *      el layout no implementa (fallback al default de la morfología).
 *   3. Espejo ESM generado (public/js/menu/themeManifest.js): contenido byte a
 *      byte igual al que emite scripts/regen-theme-manifest.js + arrays
 *      idénticos al canónico (anti-drift, mismo patrón que CSP ↔ vercel.json).
 *   4. Sanitizer: allowlists derivadas del manifest + normalización de los
 *      campos nuevos (imageMode/menuSizing) sin tocar el resto.
 *   5. popularityTiers: cuantiles con tope, muestras mínimas, proxy del chef.
 *   6. Studio: options del selector de layout y de temas == ids del manifest;
 *      filas imageModeRow/menuSizingRow presentes con label asociado.
 *   7. menu.css: un body.layout-id por morfología + clases de image/sizing.
 *   8. Wiring: menuHeader/menuRender/rutas consumen el manifest y emiten las
 *      clases y atributos; countAnalytics sigue pidiendo SOLO event_type
 *      (invariante de test-differential: popularity vive aparte).
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

const manifest = require('../api/utils/themeManifest');
const { TARGET, buildManifestEsm } = require('../scripts/regen-theme-manifest');
const { MARK_START: LIGHT_MARK_START, MARK_END: LIGHT_MARK_END, buildGeneratedBlock: buildLightBlock } = require('../scripts/regen-theme-controls-css');
const { sanitizeRestaurantPayload, ALLOWED_LAYOUTS, CLASSIC_THEMES, HELADERIA_THEMES, PERFUMERY_THEMES, ALL_THEMES } = require('../api/utils/sanitizeRestaurant');
const { computePopTiers, DISH_POPULARITY_MIN_SAMPLES } = require('../api/utils/popularityTiers');

const read = (rel) => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');

async function runTests() {
  console.log('🧪 Iniciando verificación del manifest del motor de plantillas...');

  // ── 1) Manifest canónico coherente ────────────────────────────────────────
  assert.strictEqual(manifest.LAYOUT_IDS.length, 10, 'hay 10 morfologías (9 previas + brutalist)');
  assert.strictEqual(new Set(manifest.LAYOUT_IDS).size, 10, 'ids de layout únicos');
  assert.deepStrictEqual(manifest.IMAGE_MODES, ['grid', 'none', 'hero'], 'modos de imagen canónicos');
  assert.deepStrictEqual(manifest.MENU_SIZING_MODES, ['uniform', 'popularity'], 'modos de sizing canónicos');
  for (const layout of manifest.LAYOUTS) {
    assert.ok(manifest.IMAGE_MODES.includes(layout.defaultImageMode), `${layout.id}: defaultImageMode válido`);
    assert.ok(layout.imageModes.includes(layout.defaultImageMode), `${layout.id}: soporta su propio default`);
    assert.ok(layout.imageModes.length > 0, `${layout.id}: declara al menos un imageMode`);
    assert.ok(layout.imageModes.every((m) => manifest.IMAGE_MODES.includes(m)), `${layout.id}: imageModes ⊆ IMAGE_MODES`);
    assert.ok(layout.menuSizing.includes('uniform'), `${layout.id}: siempre soporta uniform (estado histórico)`);
    assert.ok(layout.menuSizing.every((s) => manifest.MENU_SIZING_MODES.includes(s)), `${layout.id}: menuSizing ⊆ MENU_SIZING_MODES`);
  }
  assert.strictEqual(manifest.CLASSIC_THEME_IDS.length, 25, '25 paletas clásicas (con fuego/burger/veggie + classic-blanco/mar-acero/selva-oscura/neon-tokyo, oct-2026)');
  assert.strictEqual(manifest.HELADERIA_THEME_IDS.length, 17, '17 paletas de heladería (con helado-alpino + 4 temas con textura de fondo, oct-2026)');
  assert.strictEqual(manifest.PERFUMERY_THEME_IDS.length, 3, '3 paletas de perfumería (Botica Dermato + Parfum Noir + Perfu Oud, oct-2026)');
  assert.strictEqual(manifest.THEME_IDS.length, 45, '45 temas en total');
  assert.strictEqual(new Set(manifest.THEME_IDS).size, 45, 'ids de tema únicos (ningún id repetido)');
  // Los 3 buckets son DISJUNTOS: un id nunca vive en dos rubros.
  for (const t of manifest.PERFUMERY_THEME_IDS) {
    assert.ok(!manifest.HELADERIA_THEME_IDS.includes(t) && !manifest.CLASSIC_THEME_IDS.includes(t), `${t}: exclusivo de perfumería`);
  }
  for (const t of manifest.HELADERIA_THEME_IDS) {
    assert.ok(!manifest.CLASSIC_THEME_IDS.includes(t), `${t}: exclusivo de heladería (no solape con clásicos)`);
  }
  assert.ok(manifest.isValidTheme('classic') && manifest.isValidTheme('cioccolato'), 'isValidTheme acepta temas reales');
  assert.ok(manifest.isValidTheme('fuego') && manifest.isValidTheme('burger') && manifest.isValidTheme('veggie'), 'isValidTheme acepta los clásicos de vertical (oct-2026)');
  assert.ok(manifest.isValidTheme('classic-blanco') && manifest.isValidTheme('mar-acero') && manifest.isValidTheme('selva-oscura') && manifest.isValidTheme('neon-tokyo'), 'isValidTheme acepta los 4 nuevos temas clásicos (oct-2026)');
  assert.ok(manifest.isValidTheme('perfu-farmacia') && manifest.isValidTheme('perfu-noir') && manifest.isValidTheme('perfu-oud'), 'isValidTheme acepta las 3 paletas de perfumería (oct-2026)');
  assert.ok(manifest.isValidTheme('helado-alpino'), 'isValidTheme acepta helado-alpino (nuevo tema de heladería, oct-2026)');
  assert.ok(manifest.isValidTheme('helado-cono-waffle'), 'isValidTheme acepta helado-cono-waffle (textura de fondo, oct-2026)');
  assert.ok(manifest.isValidTheme('helado-neon-sunset'), 'isValidTheme acepta helado-neon-sunset (textura de fondo, oct-2026)');
  assert.ok(manifest.isValidTheme('helado-fruta-viva'), 'isValidTheme acepta helado-fruta-viva (textura de fondo, oct-2026)');
  assert.ok(manifest.isValidTheme('helado-retro-50s'), 'isValidTheme acepta helado-retro-50s (textura de fondo, oct-2026)');
  assert.ok(!manifest.isValidTheme('no-existe') && !manifest.isValidTheme('terracotta') && !manifest.isValidTheme('__proto__'), 'isValidTheme rechaza fantasma, el id roto viejo y proto');
  console.log('✓ Manifest canónico: 10 morfologías × capacidades coherentes + 45 temas (25 clásicas + 17 heladería + 3 perfumería)');

  // ── 2) Resolución: los combos no soportados caen al default ───────────────
  assert.strictEqual(manifest.resolveImageMode('classic', 'auto'), 'grid', 'classic auto → grid');
  assert.strictEqual(manifest.resolveImageMode('classic', undefined), 'grid', 'classic sin dato → grid');
  assert.strictEqual(manifest.resolveImageMode('classic', ' GRID '), 'grid', 'trim + lowercase');
  assert.strictEqual(manifest.resolveImageMode('minimalist', 'auto'), 'hero', 'Fine Dining default = hero (foto por categoría)');
  assert.strictEqual(manifest.resolveImageMode('ticker', 'hero'), 'none', 'ticker no implementa hero → su default (none)');
  assert.strictEqual(manifest.resolveImageMode('banana', 'hero'), 'hero', 'layout desconocido → se resuelve como classic (que sí soporta hero)');
  assert.strictEqual(manifest.resolveMenuSizing('classic', 'popularity'), 'popularity', 'classic soporta popularidad');
  assert.strictEqual(manifest.resolveMenuSizing('ticker', 'popularity'), 'uniform', 'ticker no soporta popularidad → uniform');
  assert.strictEqual(manifest.resolveMenuSizing('classic', 'wide'), 'uniform', 'valor raro → uniform');
  assert.strictEqual(manifest.layoutSupportsImageMode('stories', 'none'), false, 'stories no apaga fotos');
  assert.strictEqual(manifest.layoutSupportsImageMode('classic', 'hero'), true, 'classic implementa hero');
  assert.strictEqual(manifest.layoutSupportsMenuSizing('delivery', 'popularity'), false, 'delivery (lista) no escala por ancho');
  assert.strictEqual(manifest.layoutSupportsMenuSizing('brutalist', 'popularity'), true, 'brutalist soporta popularidad');
  console.log('✓ Helpers de resolución: combos no soportados caen al default (nada cuele)');

  // ── 2b) Pairing tema↔morfología: cada tema con su morfología pareja ───────
  // Los temas con firma propia viven SOLO como body.theme-X.layout-classic en
  // menu.css: fuera de classic la firma no existe y el combo se ve roto. El
  // pairing los empareja con classic y los selectores no ofrecen otra cosa.
  assert.strictEqual(manifest.CLASSIC_ONLY_THEME_IDS.length, 12, '12 temas con firma solo-classic (football dic-2026)');
  for (const id of manifest.CLASSIC_ONLY_THEME_IDS) {
    assert.deepStrictEqual(manifest.THEME_PAIRINGS[id], { layouts: ['classic'], preferred: 'classic' }, `${id}: emparejado solo con classic`);
    assert.strictEqual(manifest.resolveLayoutForTheme(id, 'stories'), 'classic', `${id}×stories → classic (su pareja)`);
    assert.strictEqual(manifest.resolveLayoutForTheme(id, 'classic'), 'classic', `${id}×classic se respeta`);
    assert.strictEqual(manifest.themeAllowsLayout(id, 'classic'), true, `${id} permite classic`);
    assert.strictEqual(manifest.themeAllowsLayout(id, 'neon'), false, `${id} no permite neon`);
  }
  for (const id of manifest.THEME_IDS) {
    assert.ok(manifest.THEME_PAIRINGS[id], `${id} tiene pairing declarado`);
    assert.ok(manifest.THEME_PAIRINGS[id].layouts.includes(manifest.THEME_PAIRINGS[id].preferred), `${id}: la preferida está entre las permitidas`);
  }
  assert.strictEqual(manifest.resolveLayoutForTheme('ticket', 'minimalist'), 'minimalist', 'paleta pura (ticket): vale en minimalist');
  assert.strictEqual(manifest.resolveLayoutForTheme('neon-tokyo', 'banana'), 'neon', 'neon-tokyo: layout desconocido → su preferida neon');
  assert.strictEqual(manifest.resolveLayoutForTheme('tema-fantasma', 'stories'), 'stories', 'tema desconocido: sin restricción inventada');
  assert.deepStrictEqual(manifest.getThemePairing('no-existe').layouts, manifest.LAYOUT_IDS, 'desconocido → todas las morfologías');
  // Exclusiones medidas en navegador (contraste WCAG dic-2026): título/plato/
  // descripción < 4.5 contra el fondo efectivo. El resto de la matriz
  // (minimalist/brutalist × paletas, neón tras re-scope de tintas) pasó.
  assert.deepStrictEqual(manifest.THEME_LAYOUT_EXCLUSIONS, { 'classic-blanco': ['neon'], ticket: ['neon'] }, 'exclusiones medidas declaradas');
  assert.ok(!manifest.themeAllowsLayout('classic-blanco', 'neon'), 'classic-blanco×neon excluido (título/plato ~1.0 medido)');
  assert.ok(!manifest.themeAllowsLayout('ticket', 'neon'), 'ticket×neon excluido (título 1.0 sin banner / desc 2.4 medido)');
  assert.strictEqual(manifest.resolveLayoutForTheme('classic-blanco', 'neon'), 'classic', 'classic-blanco×neon resuelve a classic (preferida intacta)');
  assert.strictEqual(manifest.resolveLayoutForTheme('ticket', 'neon'), 'classic', 'ticket×neon resuelve a classic');
  assert.ok(manifest.themeAllowsLayout('ticket', 'ticker'), 'ticket×ticker permitido (header papel corregido en CSS)');
  console.log('✓ Pairing tema↔morfología: 12 firmas solo-classic + paletas libres + fallbacks sin inventar');

  // ── 3) Espejo ESM generado: anti-drift byte a byte + arrays idénticos ─────
  const generated = fs.readFileSync(TARGET, 'utf8');
  assert.strictEqual(generated, buildManifestEsm(), 'el espejo ESM commiteado coincide con el canónico (regenerar: node scripts/regen-theme-manifest.js)');
  assert.ok(generated.includes('ARCHIVO GENERADO'), 'el espejo se marca como generado');
  const fe = await import(pathToFileURL(path.join(__dirname, '..', 'public', 'js', 'menu', 'themeManifest.js')).href);
  assert.deepStrictEqual(fe.LAYOUTS, manifest.LAYOUTS, 'LAYOUTS idéntico canónico ↔ espejo');
  assert.deepStrictEqual(fe.LAYOUT_IDS, manifest.LAYOUT_IDS, 'LAYOUT_IDS idéntico');
  assert.deepStrictEqual(fe.IMAGE_MODES, manifest.IMAGE_MODES, 'IMAGE_MODES idéntico');
  assert.deepStrictEqual(fe.MENU_SIZING_MODES, manifest.MENU_SIZING_MODES, 'MENU_SIZING_MODES idéntico');
  assert.deepStrictEqual(fe.THEME_IDS, manifest.THEME_IDS, 'THEME_IDS idéntico');
  assert.deepStrictEqual(fe.CLASSIC_THEME_IDS, manifest.CLASSIC_THEME_IDS, 'CLASSIC_THEME_IDS idéntico');
  assert.deepStrictEqual(fe.HELADERIA_THEME_IDS, manifest.HELADERIA_THEME_IDS, 'HELADERIA_THEME_IDS idéntico');
  assert.deepStrictEqual(fe.PERFUMERY_THEME_IDS, manifest.PERFUMERY_THEME_IDS, 'PERFUMERY_THEME_IDS idéntico');
  assert.deepStrictEqual(fe.THEME_PAIRINGS, manifest.THEME_PAIRINGS, 'THEME_PAIRINGS idéntico canónico ↔ espejo');
  console.log('✓ Espejo ESM generado sin drift (contenido + arrays == canónico)');

  // ── 3b) Listas de temas claros generadas en menu.css: paridad + invariantes ─
  // La membresía clara vive SOLO en el manifest (LIGHT_SURFACE_THEME_IDS);
  // la región [generated:theme-light-rules] de menu.css se regenera con
  // scripts/regen-theme-controls-css.js y acá se exige byte a byte.
  assert.strictEqual(new Set(manifest.LIGHT_SURFACE_THEME_IDS).size, manifest.LIGHT_SURFACE_THEME_IDS.length, 'LIGHT_SURFACE sin duplicados');
  assert.deepStrictEqual(manifest.EVENT_THEME_IDS, ['wedding', 'cumple15', 'birthday', 'catering'], 'EVENT_THEME_IDS canónicos');
  assert.ok(manifest.EVENT_THEME_IDS.every((id) => !manifest.THEME_IDS.includes(id)), 'eventos fuera de THEME_IDS (viven por resolveEventTheme)');
  assert.ok(manifest.LIGHT_SURFACE_THEME_IDS.every((id) => manifest.THEME_IDS.includes(id) || manifest.EVENT_THEME_IDS.includes(id)), 'toda superficie clara es tema del manifest o de evento');
  assert.deepStrictEqual([...manifest.HELADERIA_LIGHT_THEME_IDS].sort(), manifest.LIGHT_SURFACE_THEME_IDS.filter((id) => manifest.HELADERIA_THEME_IDS.includes(id)).sort(), 'HELADERIA_LIGHT == intersección');
  assert.strictEqual(manifest.HELADERIA_LIGHT_THEME_IDS.length, 14, '14 heladerías claras en la lista generada');
  for (const dark of ['cioccolato', 'helado-mora', 'helado-neon-sunset']) {
    assert.ok(!manifest.LIGHT_SURFACE_THEME_IDS.includes(dark), `${dark} oscura fuera de la lista clara`);
  }
  const menuCssLight = fs.readFileSync(path.join(__dirname, '..', 'public', 'css', 'menu.css'), 'utf8');
  const markStartIdx = menuCssLight.indexOf(LIGHT_MARK_START);
  const markEndIdx = menuCssLight.indexOf(LIGHT_MARK_END);
  assert.ok(markStartIdx >= 0 && markEndIdx > markStartIdx, 'región [generated:theme-light-rules] presente en menu.css');
  const regionStart = menuCssLight.indexOf('\n', markStartIdx) + 1;
  const regionEnd = menuCssLight.lastIndexOf('\n', markEndIdx) + 1;
  // CRLF→LF antes de comparar: el blob es LF pero un checkout con
  // core.autocrlf=true (Windows) materializa CRLF y la paridad de CONTENIDO
  // es la que importa (mismo criterio que los hashes CSP).
  assert.strictEqual(menuCssLight.slice(regionStart, regionEnd).replace(/\r\n/g, '\n'), buildLightBlock().replace(/\r\n/g, '\n'), 'región de temas claros == generada desde el manifest (regenerar: node scripts/regen-theme-controls-css.js)');
  console.log('✓ Listas de temas claros generadas sin drift (manifest → región CSS byte a byte)');

  // ── 4) Sanitizer: allowlists del manifest + campos nuevos ─────────────────
  assert.deepStrictEqual(ALLOWED_LAYOUTS, manifest.LAYOUT_IDS, 'ALLOWED_LAYOUTS DERIVA del manifest (misma lista)');
  assert.deepStrictEqual(CLASSIC_THEMES, manifest.CLASSIC_THEME_IDS, 'CLASSIC_THEMES == manifest');
  assert.deepStrictEqual(HELADERIA_THEMES, manifest.HELADERIA_THEME_IDS, 'HELADERIA_THEMES == manifest');
  assert.deepStrictEqual(PERFUMERY_THEMES, manifest.PERFUMERY_THEME_IDS, 'PERFUMERY_THEMES == manifest');
  assert.deepStrictEqual(ALL_THEMES, manifest.THEME_IDS, 'ALL_THEMES == manifest');
  const base = { name: 'Local Manifest', slug: 'local-manifest' };
  assert.strictEqual(sanitizeRestaurantPayload({ ...base, layout: 'brutalist' }).layout, 'brutalist', 'brutalist persiste (allowlist nueva)');
  assert.strictEqual(sanitizeRestaurantPayload({ ...base, layout: 'no-existe' }).layout, 'classic', 'layout desconocido → classic');
  assert.strictEqual(sanitizeRestaurantPayload({ ...base, layout: 'BRUTALIST' }).layout, 'brutalist', 'case-insensitive');
  assert.strictEqual(sanitizeRestaurantPayload({ ...base, imageMode: 'hero' }).imageMode, 'hero', 'imageMode allowlist: hero persiste');
  assert.strictEqual(sanitizeRestaurantPayload({ ...base, imageMode: 'auto' }).imageMode, 'auto', 'imageMode auto persiste (default del layout)');
  assert.strictEqual(sanitizeRestaurantPayload({ ...base, imageMode: 'banana' }).imageMode, 'auto', 'imageMode raro → auto');
  assert.strictEqual(sanitizeRestaurantPayload({ ...base, menuSizing: 'popularity' }).menuSizing, 'popularity', 'menuSizing allowlist: popularity persiste');
  assert.strictEqual(sanitizeRestaurantPayload({ ...base, menuSizing: 'huge' }).menuSizing, 'uniform', 'menuSizing raro → uniform');
  const defaults = sanitizeRestaurantPayload({ ...base });
  assert.strictEqual(defaults.imageMode, 'auto', 'sin dato → imageMode auto');
  assert.strictEqual(defaults.menuSizing, 'uniform', 'sin dato → menuSizing uniform');

  // ── 4b) GATING TRIPLE de temas por rubro (heladería ↔ perfumería ↔ resto)
  assert.strictEqual(sanitizeRestaurantPayload({ ...base, businessType: 'perfumery', theme: 'gamer' }).theme, 'perfu-farmacia', 'perfumería con theme de restaurante → botica (default del rubro)');
  assert.strictEqual(sanitizeRestaurantPayload({ ...base, businessType: 'perfumery', theme: 'helado-fiesta' }).theme, 'perfu-farmacia', 'perfumería con theme de heladería → botica (nunca confeti en una farmacia)');
  assert.strictEqual(sanitizeRestaurantPayload({ ...base, businessType: 'perfumery', theme: 'terracotta' }).theme, 'perfu-farmacia', 'perfumería con theme inexistente (cuentas viejas como la demo) → botica');
  assert.strictEqual(sanitizeRestaurantPayload({ ...base, businessType: 'perfumery', theme: 'perfu-noir' }).theme, 'perfu-noir', 'perfumería mantiene su paleta noir');
  assert.strictEqual(sanitizeRestaurantPayload({ ...base, businessType: 'perfumery', theme: 'perfu-farmacia' }).theme, 'perfu-farmacia', 'perfumería mantiene su paleta default');
  assert.strictEqual(sanitizeRestaurantPayload({ ...base, businessType: 'restaurant', theme: 'perfu-noir' }).theme, 'emerald', 'restaurante jamás viste perfumería → emerald');
  assert.strictEqual(sanitizeRestaurantPayload({ ...base, businessType: 'heladeria', theme: 'perfu-noir' }).theme, 'helado-fiesta', 'heladería jamás viste perfumería → fiesta');
  assert.strictEqual(sanitizeRestaurantPayload({ ...base, businessType: 'events', theme: 'perfu-farmacia' }).theme, 'emerald', 'evento jamás viste perfumería → emerald');
  assert.strictEqual(sanitizeRestaurantPayload({ ...base, businessType: 'heladeria', theme: 'classic' }).theme, 'helado-fiesta', 'heladería con clásico → fiesta (regla previa intacta)');
  const lockedHeladeria = sanitizeRestaurantPayload({ ...base, businessType: 'heladeria', theme: 'emerald' });
  assert.strictEqual(lockedHeladeria.theme, 'helado-fiesta', 'el candado de rubro de heladería sigue intacto (emerald → helado-fiesta)');
  console.log('✓ Sanitizer: allowlists derivadas del manifest + imageMode/menuSizing normalizados');

  // ── 5) popularityTiers: unidades puras ────────────────────────────────────
  const dishes = (n) => Array.from({ length: n }, (_, i) => ({ id: `d${i}`, name: `Plato ${i}` }));

  // Sin datos → todos 1 (uniforme, el estado histórico)
  let tiers = computePopTiers(dishes(5), null);
  assert.deepStrictEqual([...tiers.values()], [1, 1, 1, 1, 1], 'sin datos → uniforme (nadie chico por accidente)');

  // Proxy del chef cuando no hay evidencia estadística
  const withChef = [...dishes(4), { id: 'chef', name: 'Del chef', is_chef_recommended: true }];
  tiers = computePopTiers(withChef, null);
  assert.strictEqual(tiers.get('chef'), 2, 'sin scores, el recomendado por el chef gana el tier grande');
  assert.strictEqual(tiers.get('d0'), 1, 'sin scores, el resto queda normal');

  // Muestras insuficientes → se ignora el ranking y manda el chef (o uniforme)
  const scarce = { scores: { d0: 1, d1: 0.5 }, samples: DISH_POPULARITY_MIN_SAMPLES - 1 };
  tiers = computePopTiers(dishes(3), scarce);
  assert.deepStrictEqual([...tiers.values()], [1, 1, 1], `con < ${DISH_POPULARITY_MIN_SAMPLES} muestras no se confía en el ranking`);

  // Ranking con evidencia: top 20% → 2 (tope 4), siguiente 30% → 1, resto → 0
  const ten = dishes(10);
  const tenScores = {};
  ten.forEach((d, i) => { tenScores[d.id] = Math.round(((10 - i) / 10) * 100) / 100; });
  tiers = computePopTiers(ten, { scores: tenScores, samples: 500 });
  assert.strictEqual(tiers.get('d0'), 2, 'el más clickeado es tier 2');
  assert.strictEqual(tiers.get('d1'), 2, 'top 20% de 10 = 2 platos en tier 2');
  assert.strictEqual(tiers.get('d2'), 1, 'siguiente 30% → tier 1');
  assert.strictEqual(tiers.get('d9'), 0, 'la cola → tier 0 (chico, pero nunca invisibile)');

  // El tope de "grandes": 50 platos con evidencia → solo 4 tier 2
  const fifty = dishes(50);
  const fiftyScores = {};
  fifty.forEach((d, i) => { fiftyScores[d.id] = Math.round(((50 - i) / 50) * 100) / 100; });
  tiers = computePopTiers(fifty, { scores: fiftyScores, samples: 900 });
  assert.strictEqual([...tiers.values()].filter((t) => t === 2).length, 4, 'tope de 4 platos destacados (top 20% cap 4)');

  // Plato nuevo sin score → neutral (1), nunca castigado
  const mixed = [...dishes(10), { id: 'recien', name: 'Nuevo' }];
  tiers = computePopTiers(mixed, { scores: tenScores, samples: 500 });
  assert.strictEqual(tiers.get('recien'), 1, 'plato sin score → tier neutral');
  console.log('✓ popularityTiers: cuantiles con tope, muestras mínimas y proxy del chef');

  // ── 6) Studio: options del selector y filas del motor de plantillas ───────
  const studioHtml = read('public/studio.html');
  const layoutSelectMatch = studioHtml.match(/<select id="inputMenuLayout"[\s\S]*?<\/select>/);
  assert.ok(layoutSelectMatch, 'studio.html tiene el selector #inputMenuLayout');
  for (const id of manifest.LAYOUT_IDS) {
    assert.ok(layoutSelectMatch[0].includes(`<option value="${id}"`), `el selector de layout ofrece ${id}`);
  }
  const themeSelectMatch = studioHtml.match(/<select id="inputThemeBg"[\s\S]*?<\/select>/);
  assert.ok(themeSelectMatch, 'studio.html tiene el selector #inputThemeBg');
  for (const id of manifest.THEME_IDS) {
    assert.ok(themeSelectMatch[0].includes(`<option value="${id}"`), `el selector de temas ofrece ${id}`);
  }
  assert.ok(studioHtml.includes('id="imageModeRow"') && studioHtml.includes('for="inputImageMode"'), 'fila imageMode con label asociado');
  assert.ok(studioHtml.includes('id="menuSizingRow"') && studioHtml.includes('for="inputMenuSizing"'), 'fila menuSizing con label asociado');
  const studioJs = read('public/js/studio.js');
  assert.ok(studioJs.includes("from './menu/themeManifest.js'"), 'studio.js importa el manifest generado (fuente única de capacidades)');
  assert.ok(studioJs.includes('updateLayoutCapabilityRows'), 'studio.js muestra/oculta filas según la morfología elegida');
  assert.ok(studioJs.includes('restaurant.imageMode') && studioJs.includes('restaurant.menuSizing'), 'studio.js guarda/carga los campos nuevos');
  assert.ok(studioJs.includes('THEME_PAIRINGS') && studioJs.includes('syncLayoutOptionsForTheme'), 'studio.js cablea el pairing tema↔morfología desde el espejo');
  console.log('✓ Studio: options == manifest, filas con label y wiring desde el espejo ESM');

  // ── 7) menu.css: una clase base por morfología + image/sizing ─────────────
  const menuCss = read('public/css/menu.css');
  for (const id of manifest.LAYOUT_IDS) {
    if (id === 'classic') continue; // classic es la BASE: estilos por defecto, sin bloque propio
    assert.ok(menuCss.includes(`body.layout-${id}`), `menu.css define body.layout-${id}`);
  }
  for (const mode of manifest.IMAGE_MODES) {
    const selector = mode === 'grid' ? 'body.layout-minimalist.image-grid' : `body.image-${mode}`;
    assert.ok(menuCss.includes(selector), `menu.css estiliza el modo de imagen (${selector})`);
  }
  assert.ok(menuCss.includes('body.sizing-popularity'), 'menu.css estiliza body.sizing-popularity');
  assert.ok(/body\.layout-neon \{[^}]*--chalk-dim:\s*#93A99E/.test(menuCss), 'neon: tintas secundarias claras re-scopeadas (descripciones legibles en temas claros)');
  assert.ok(/body\.theme-ticket\.has-hero-banner \.menu-header \{\s*background:\s*#FAF6EE/.test(menuCss), 'ticket con banner: header papel sólido (el título oscuro no queda invisible)');
  assert.ok(menuCss.includes('[data-pop-tier="2"]'), 'el tier grande se ancha con data-pop-tier');
  assert.ok(menuCss.includes('.category-hero-img'), 'la foto protagonista por categoría tiene sus estilos');
  assert.ok(menuCss.includes('--bg-chalkboard: #F7F4ED'), 'Fine Dining usa marfil (la promesa de minimalist)');
  // Los layouts de papel re-scopean las tintas del header a tinta: el bloque
  // base re-scopea --chalk-white a claro asumiendo "header siempre oscuro" y
  // rompe los controles al volverlo papel (bug QA: Información invisible).
  for (const id of ['minimalist', 'brutalist']) {
    const headerBlock = new RegExp(`body\\.layout-${id} \\.menu-header \\{[^}]*`).exec(menuCss)?.[0] || '';
    assert.ok(headerBlock.includes('--chalk-white:'), `body.layout-${id} .menu-header re-scopea --chalk-white a tinta`);
  }
  console.log('✓ menu.css: 10 morfologías + image modes + sizing + hero + marfil + tintas de header en papel');

  // ── 8) Wiring frontend/backend + invariante de countAnalytics ─────────────
  const headerModSrc = read('public/js/menu/menuHeader.js');
  assert.ok(headerModSrc.includes("from './themeManifest.js'"), 'menuHeader importa el manifest (literales fuera)');
  assert.ok(headerModSrc.includes('image-'), 'menuHeader agrega las clases image-*');
  assert.ok(headerModSrc.includes('sizing-popularity'), 'menuHeader agrega la clase sizing-popularity');
  assert.ok(headerModSrc.includes("'?img='") || headerModSrc.includes('"img"') || headerModSrc.includes("get('img')"), 'preview ?img= (espejo de ?morph=)');
  assert.ok(headerModSrc.includes("get('sizing')"), 'preview ?sizing= (espejo de ?morph=)');
  const renderSrc = read('public/js/menu/menuRender.js');
  assert.ok(renderSrc.includes('data-pop-tier'), 'menuRender emite data-pop-tier en las cartas');
  assert.ok(renderSrc.includes('category-hero-img'), 'menuRender inyecta la foto protagonista por categoría');
  const menuJsThemesSrc = read('public/js/menu.js');
  assert.ok(menuJsThemesSrc.includes("import { LAYOUT_IDS, CLASSIC_THEME_IDS, HELADERIA_THEME_IDS, PERFUMERY_THEME_IDS, THEME_PAIRINGS } from './menu/themeManifest.js'"), 'menu.js importa las listas de temas del ESPEJO (sin copias locales que se revisen a mano)');
  assert.ok(headerModSrc.includes('THEME_PAIRINGS') && headerModSrc.includes('pairing.layouts.includes'), 'menuHeader resuelve el pairing en preview (?theme=/?morph=)');
  assert.ok(menuJsThemesSrc.includes('THEME_PAIRINGS') && menuJsThemesSrc.includes('b.disabled = true') && menuJsThemesSrc.includes('pairing.layouts.includes(m)'), 'probador demo: píldoras de morfología incompatibles deshabilitadas por pairing + guard en setDemoMorph');
  assert.ok(menuJsThemesSrc.includes('no compatible con la morfología actual'), 'probador demo: píldoras de TEMA incompatibles con la morfología actual deshabilitadas (viceversa)');
  assert.ok(studioJs.includes('syncThemeForLayoutChange') && studioJs.includes('themePairing.layouts.includes(layoutForPairing)'), 'studio.js: temas deshabilitados por pairing + snap de tema al cambiar de morfología');
  assert.ok(menuCss.includes('.demo-theme-pill:disabled'), 'menu.css estiliza la píldora deshabilitada del probador');
  // Gating por rubro en la demo/probador: la perfumería SOLO ve sus paletas
  assert.ok(menuJsThemesSrc.includes("bizType === 'perfumery'") && menuJsThemesSrc.includes('PERFUMERY_THEME_IDS'), 'demoAllowedThemes() da la perfumería SOLO sus paletas (slope de heladería intacto)');
  assert.ok(!/const CLASSIC_THEMES = \[/.test(menuJsThemesSrc) && !/HELADERIA_THEMES_MENU\s*=/.test(menuJsThemesSrc), 'sin array de temas hardcodeado en menu.js (drift por paleta nueva = tema invisible en la demo)');
  const menuRouterSrc = read('api/routes/menu.js');
  assert.ok(menuRouterSrc.includes('resolveImageMode') && menuRouterSrc.includes('resolveMenuSizing'), 'ruta del menú resuelve las dimensiones server-side');
  assert.ok(menuRouterSrc.includes('computePopTiers') && menuRouterSrc.includes('popTier'), 'ruta del menú adjunta popTier solo con sizing activo');
  assert.ok(menuRouterSrc.includes("req.query.sizing"), 'preview ?sizing= entendido por el server');
  const telemetrySrc = read('api/services/telemetry.js');
  assert.ok(telemetrySrc.includes("getEvents(restaurantId, { columns: 'event_type' })"), 'countAnalytics sigue pidiendo SOLO event_type (invariante de test-differential: dishPopularity vive en computeDishPopularity aparte)');
  assert.ok(telemetrySrc.includes('computeDishPopularity') && telemetrySrc.includes('projectAnalytics'), 'telemetry expone computeDishPopularity + projectAnalytics');
  console.log('✓ Wiring: menú (header/render/ruta) + invariante de countAnalytics intacto');

  console.log('🎉 ¡TODAS LAS PRUEBAS DEL MANIFEST DE PLANTILLAS PASARON AL 100%!');
}

runTests().catch((err) => {
  console.error('❌ Error en pruebas del manifest de plantillas:', err);
  process.exit(1);
});
