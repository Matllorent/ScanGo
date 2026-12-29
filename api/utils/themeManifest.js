/**
 * api/utils/themeManifest.js
 * ──────────────────────────
 * MANIFEST CANÓNICO del motor de plantillas. Fuente única de verdad de:
 *   - las 10 morfologías (layouts) y sus capacidades por layout
 *     (`defaultImageMode`, `imageModes` soportados y `menuSizing` soportado);
 *   - los modos de imagen (`imageMode`: miniatura por plato / sin fotos /
 *     foto protagonista por categoría) y los modos de sizing
 *     (`menuSizing`: uniforme / popularidad);
 *   - los ids de tema (17 clásicas + 12 de heladería).
 *
 * El frontend plano (ESM sin bundler) no puede require() este módulo (CJS),
 * así que `scripts/regen-theme-manifest.js` genera el espejo ESM en
 * `public/js/menu/themeManifest.js` y `tests/test-theme-manifest.js` falla si
 * hay drift (mismo patrón que securityHeaders.js ↔ vercel.json ↔ test-csp.js).
 * El Studio consume el manifest importando ese espejo desde studio.js.
 *
 * Puro: cero I/O y cero requires (guard de arquitectura B de api/utils).
 */

/** Valores válidos de `restaurant.imageMode` (más 'auto' = default del layout). */
const IMAGE_MODES = ['grid', 'none', 'hero'];
/** Valores válidos de `restaurant.menuSizing`. */
const MENU_SIZING_MODES = ['uniform', 'popularity'];

/**
 * Capacidades por morfología:
 *  - defaultImageMode: qué ve el comensal si el dueño no elige nada.
 *  - imageModes: modos que el layout implementa en CSS/JS (el Studio solo
 *    ofrece estos; el sanitizer y el payload resuelven contra esta lista).
 *  - menuSizing: 'popularity' solo donde el grid admite cartas destacadas
 *    (las listas tipográficas y el overlay de stories no escalan por ancho).
 */
const LAYOUTS = [
  { id: 'classic', defaultImageMode: 'grid', imageModes: ['grid', 'none', 'hero'], menuSizing: ['uniform', 'popularity'] },
  { id: 'bento', defaultImageMode: 'grid', imageModes: ['grid', 'none', 'hero'], menuSizing: ['uniform', 'popularity'] },
  { id: 'minimalist', defaultImageMode: 'hero', imageModes: ['hero', 'grid', 'none'], menuSizing: ['uniform', 'popularity'] },
  { id: 'neon', defaultImageMode: 'grid', imageModes: ['grid', 'none', 'hero'], menuSizing: ['uniform', 'popularity'] },
  { id: 'billboard', defaultImageMode: 'grid', imageModes: ['grid', 'none'], menuSizing: ['uniform', 'popularity'] },
  { id: 'ticker', defaultImageMode: 'none', imageModes: ['none'], menuSizing: ['uniform'] },
  { id: 'sticker', defaultImageMode: 'grid', imageModes: ['grid'], menuSizing: ['uniform'] },
  { id: 'delivery', defaultImageMode: 'grid', imageModes: ['grid'], menuSizing: ['uniform'] },
  { id: 'stories', defaultImageMode: 'grid', imageModes: ['grid'], menuSizing: ['uniform'] },
  { id: 'brutalist', defaultImageMode: 'grid', imageModes: ['grid', 'none', 'hero'], menuSizing: ['uniform', 'popularity'] }
];

/** 25 paletas clásicas (rubros que no son heladería ni perfumería).
 * Smash Urban se mantiene como tema por defecto del producto. Los nuevos
 * temas clásicos se agregan como opciones adicionales sin alterar el default.
 */
const CLASSIC_THEME_IDS = [
  'classic', 'emerald', 'rustic', 'taqueria', 'bar', 'moderna', 'foodtruck', 'gamer',
  'otaku', 'explosivo', 'infantil', 'alegre', 'basketball', 'football',
  'smash-urban', 'glass-gastro', 'ticket', 'nordico', 'fuego', 'burger', 'veggie',
  'classic-blanco', 'mar-acero', 'selva-oscura', 'neon-tokyo'
];
/** 17 paletas exclusivas de heladería (rubro de primera clase).
 * Helado-alpino es premium: blanco nieve, azul hielo y abeto.
 * Los 4 nuevos (oct-2026) traen textura de fondo real, no solo color:
 * - helado-cono-waffle: patrón de conos waffle en el fondo (artesanal, cálido).
 * - helado-neon-sunset: radiales neón sobre fondo oscuro (heladería nocturna).
 * - helado-fruta-viva: rodajas de cítricos suaves en esquinas (verano, fresco).
 * - helado-retro-50s: cuadros vichy rojo/blanco (clásica estadounidense años 50).
 */
const HELADERIA_THEME_IDS = [
  'helado-fiesta', 'helado-menta', 'helado-tropical', 'helado-pastel', 'gelateria', 'cioccolato',
  'helado-fresa', 'helado-dulce', 'helado-pistacho', 'helado-cielo', 'helado-mora', 'helado-crema',
  'helado-alpino',
  'helado-cono-waffle', 'helado-neon-sunset', 'helado-fruta-viva', 'helado-retro-50s'
];
/**
 * 3 paletas exclusivas de PERFUMERÍA (rubro de primera clase, oct-2026).
 * Perfu-oud es la línea oriental/lujo: burdeos, oro y ámbar, para perfumería
 * nicho y fragancias de autor.
 */
const PERFUMERY_THEME_IDS = [
  'perfu-farmacia', 'perfu-noir', 'perfu-oud'
];
/** Temas de evento (fuera de THEME_IDS): los aplica `resolveEventTheme`
 *  (businessType='events' o ?event=) REEMPLAZANDO al tema del local. */
const EVENT_THEME_IDS = ['wedding', 'cumple15', 'birthday', 'catering'];
/** Temas de superficie clara SIN rescope propio de barra de controles ni de
 *  inputs de modal: su CSS vive en la región GENERADA de menu.css
 *  (`scripts/regen-theme-controls-css.js` emite las listas :is() desde acá;
 *  paridad byte a byte en test-theme-manifest). Los temas claros CON rescope
 *  propio (nordico, burger, veggie, ticket, taqueria, perfu-farmacia) NO
 *  están: lista nueva acá solo si el tema no trae su rescope. */
const LIGHT_SURFACE_THEME_IDS = [
  'classic-blanco',
  'helado-fiesta', 'helado-menta', 'helado-tropical', 'helado-pastel', 'gelateria',
  'helado-fresa', 'helado-dulce', 'helado-pistacho', 'helado-cielo', 'helado-crema',
  'helado-alpino', 'helado-cono-waffle', 'helado-fruta-viva', 'helado-retro-50s',
  ...EVENT_THEME_IDS
];
/** Subconjunto heladería de LIGHT_SURFACE (slogan/categoría en gold-ink). */
const HELADERIA_LIGHT_THEME_IDS = LIGHT_SURFACE_THEME_IDS.filter((id) => HELADERIA_THEME_IDS.includes(id));

const LAYOUT_IDS = LAYOUTS.map((l) => l.id);
const THEME_IDS = [...CLASSIC_THEME_IDS, ...HELADERIA_THEME_IDS, ...PERFUMERY_THEME_IDS];

/**
 * PAIRING tema ↔ morfología (dic-2026): cada tema visual se diseñó con una
 * morfología que le queda bien, y ofrecerle cualquier otra ROMPE su firma.
 * Los temas con morfología propia viven SOLO como `body.theme-X.layout-classic`
 * en menu.css (la cancha de basketball, las facetas de emerald, la doble sombra
 * de explosivo, el LED, la tipografía corrida de moderna…): fuera de classic
 * pierden su identidad y quedan paleta suelta sobre una estructura ajena.
 * Esos 12 temas quedan emparejados con classic y los selectores (probador de
 * la demo, Studio) no ofrecen otra morfología para ellos; elegir uno de estos
 * temas con otra morfología activa resuelve a su pareja (classic).
 * El resto son paletas puras (su CSS no está scopeado a un layout): valen en
 * las 10 morfologías y su preferida es classic — salvo neon-tokyo, que nació
 * para el Nightbar. Tema desconocido (ids de evento fuera del manifest) ⇒
 * todas las morfologías, preferida classic: nunca inventa una restricción.
 */
const CLASSIC_ONLY_THEME_IDS = [
  'emerald', 'moderna', 'explosivo', 'basketball', 'football', 'nordico', 'fuego', 'burger', 'veggie',
  'perfu-farmacia', 'perfu-noir', 'perfu-oud'
];

const THEME_PAIRINGS = {};
for (const id of THEME_IDS) {
  THEME_PAIRINGS[id] = CLASSIC_ONLY_THEME_IDS.includes(id)
    ? { layouts: ['classic'], preferred: 'classic' }
    : { layouts: [...LAYOUT_IDS], preferred: id === 'neon-tokyo' ? 'neon' : 'classic' };
}

/**
 * Exclusiones puntuales medidas en navegador (dic-2026, contraste WCAG de
 * título/plato/descripción contra el fondo efectivo, tema × morfología):
 *  - classic-blanco × neon: título 1.0 / plato 1.1 (tinta oscura sobre el
 *    fondo oscuro forzado del Nightbar; su bloque va DESPUÉS del layout y
 *    pisa sus vars) — ilegible.
 *  - ticket × neon: título 1.0 sin banner (el header oscuro del Nightbar
 *    gana sobre el papel del ticket) y descripción 2.4 aun con banner.
 * El resto de la matriz medida pasó: minimalist/brutalist con las 17
 * paletas de restaurante (≥14:1 título/plato), heladería × minimalist y
 * brutalist, y neón tras re-scopear --chalk-muted/--chalk-dim claras en
 * layout-neon (descripciones 2.8–4.4 → 7.3). Los selectores solo ofrecen
 * morfología/tema si el pairing lo permite (en ambos sentidos).
 */
const THEME_LAYOUT_EXCLUSIONS = {
  'classic-blanco': ['neon'],
  ticket: ['neon']
};
for (const [id, excluded] of Object.entries(THEME_LAYOUT_EXCLUSIONS)) {
  const pairing = THEME_PAIRINGS[id];
  if (!pairing) continue;
  pairing.layouts = pairing.layouts.filter((l) => !excluded.includes(l));
  if (!pairing.layouts.includes(pairing.preferred)) pairing.preferred = pairing.layouts[0];
}

/** Devuelve la entrada del layout o null (id huérfano ⇒ null, nunca inventa). */
function getLayout(id) {
  return LAYOUTS.find((l) => l.id === id) || null;
}

function layoutSupportsImageMode(layoutId, mode) {
  const layout = getLayout(layoutId);
  return Boolean(layout && IMAGE_MODES.includes(mode) && layout.imageModes.includes(mode));
}

function layoutSupportsMenuSizing(layoutId, sizing) {
  const layout = getLayout(layoutId);
  return Boolean(layout && MENU_SIZING_MODES.includes(sizing) && layout.menuSizing.includes(sizing));
}

/**
 * Resuelve el modo de imagen EFECTIVO de un layout: 'auto' (o cualquier
 * valor fuera de la lista del layout) cae al default de la morfología.
 * Así un combo viejo o manual (p.ej. 'hero' en ticker) nunca cuele.
 */
function resolveImageMode(layoutId, rawMode) {
  const layout = getLayout(layoutId) || getLayout('classic');
  const mode = typeof rawMode === 'string' ? rawMode.trim().toLowerCase() : '';
  if (!mode || mode === 'auto') return layout.defaultImageMode;
  return layout.imageModes.includes(mode) ? mode : layout.defaultImageMode;
}

/**
 * Resuelve el sizing EFECTIVO: 'popularity' solo si el layout lo soporta;
 * cualquier otra cosa ⇒ 'uniform' (tamaño parejo, el estado histórico).
 */
function resolveMenuSizing(layoutId, rawSizing) {
  const layout = getLayout(layoutId) || getLayout('classic');
  const sizing = typeof rawSizing === 'string' ? rawSizing.trim().toLowerCase() : '';
  return layout.menuSizing.includes(sizing) ? sizing : 'uniform';
}

function isValidTheme(id) {
  return THEME_IDS.includes(id);
}

/** Pairing de un tema; id desconocido ⇒ todas las morfologías (sin inventar). */
function getThemePairing(themeId) {
  return THEME_PAIRINGS[themeId] || { layouts: [...LAYOUT_IDS], preferred: 'classic' };
}

function themeAllowsLayout(themeId, layoutId) {
  return getThemePairing(themeId).layouts.includes(layoutId);
}

/**
 * Resuelve la morfología EFECTIVA para un tema: la pedida si el tema la
 * soporta; si no, su pareja preferida. Espejo de resolveImageMode: un combo
 * no diseñado (tema-firma × otra morfología) nunca cuele al render.
 */
function resolveLayoutForTheme(themeId, layoutId) {
  const pairing = getThemePairing(themeId);
  return pairing.layouts.includes(layoutId) ? layoutId : pairing.preferred;
}

module.exports = {
  IMAGE_MODES,
  MENU_SIZING_MODES,
  LAYOUTS,
  LAYOUT_IDS,
  CLASSIC_THEME_IDS,
  HELADERIA_THEME_IDS,
  PERFUMERY_THEME_IDS,
  THEME_IDS,
  EVENT_THEME_IDS,
  LIGHT_SURFACE_THEME_IDS,
  HELADERIA_LIGHT_THEME_IDS,
  CLASSIC_ONLY_THEME_IDS,
  THEME_LAYOUT_EXCLUSIONS,
  THEME_PAIRINGS,
  getLayout,
  getThemePairing,
  themeAllowsLayout,
  resolveLayoutForTheme,
  layoutSupportsImageMode,
  layoutSupportsMenuSizing,
  resolveImageMode,
  resolveMenuSizing,
  isValidTheme
};
