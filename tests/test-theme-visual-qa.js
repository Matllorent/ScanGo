/**
 * tests/test-theme-visual-qa.js
 * ─────────────────────────────
 * Guard permanente de contraste visual por tema (nacido del pulido dic-2026:
 * precios camuflados en mar-acero/selva-oscura/neon-tokyo, slogans deslavados
 * en heladerías claras, títulos invisibles en eventos).
 *
 * §1 ESTÁTICA (siempre corre, sin navegador): resuelve el CSS real de
 *    `public/css/menu.css` por tema (vars `:root` → bloque del tema → bloque
 *    `layout-classic` del tema, espejando la cascada) y exige WCAG AA contra
 *    la superficie efectiva:
 *      · .dish-name / .dish-desc / .dish-price  ≥ 4.5:1 sobre --surface-card
 *      · .category-title                        ≥ 3.0:1 sobre --bg-chalkboard (texto grande)
 *    El color de cada elemento sale de la regla GANADORA real (base vs.
 *    scoped por tema/layout-classic, última en el archivo a igual rango),
 *    resolviendo var()/color-mix() contra las vars del tema. Esto caza el
 *    bug "precio = --chalk-gold-ink = el fondo" sin navegador.
 * §2 NAVEGADOR REAL (Playwright, SKIP honesto si no hay Chromium): abre la
 *    demo de cada rubro con ?theme=<id> (y los 4 de evento con ?event=),
 *    mide fg/bg computados y exige los mismos umbrales en contextos sólidos.
 *    Lo que va sobre foto/degradé (título con hero) se omite a propósito:
 *    no hay un único fondo contra el cual medir. El título/slogan SÍ se
 *    exigen cuando el fondo sólido se encuentra en el header (no en body).
 * §3 Wiring: los 45 temas del manifest + 4 de evento tienen job, y cada rubro
 *    resuelve su demo.
 *
 * Correr: `node tests/test-theme-visual-qa.js` o `npm run test:theme-visual`.
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const http = require('http');

const ROOT = path.join(__dirname, '..');
const manifest = require('../api/utils/themeManifest');
const { getDemoRestaurant } = require('../api/utils/demoRestaurants');

const EVENT_THEMES = ['wedding', 'cumple15', 'birthday', 'catering'];

/* ── Utilidades de color ─────────────────────────────────────────────────── */
function parseHexColor(raw) {
  if (typeof raw !== 'string') return null;
  const m = raw.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!m) return null;
  let h = m[1];
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
}
function luminance([r, g, b]) {
  const f = (u) => { const s = u / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
function contrast(a, b) {
  const la = luminance(a); const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
/** Composita rgba([r,g,b,a]) sobre un fondo opaco. */
function flatten(color, bg) {
  if (!color || !Array.isArray(color) || color.length === 3) return color;
  const [r, g, b, a] = color;
  return [0, 1, 2].map((i) => Math.round(color[i] * a + bg[i] * (1 - a)));
}
function splitTopLevel(s, sep = ',') {
  const parts = []; let depth = 0; let cur = '';
  for (const ch of s) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (ch === sep && depth === 0) { parts.push(cur); cur = ''; } else cur += ch;
  }
  if (cur.trim() !== '') parts.push(cur);
  return parts;
}
function findMatchingParen(s, openIdx) {
  let depth = 0;
  for (let i = openIdx; i < s.length; i++) {
    if (s[i] === '(') depth++;
    if (s[i] === ')') { depth--; if (depth === 0) return i; }
  }
  return -1;
}
/** Resuelve un valor CSS de color (hex, var(), color-mix, rgb/rgba) a [r,g,b] o [r,g,b,a]. */
function resolveColor(raw, vars, depth = 0) {
  if (typeof raw !== 'string' || depth > 6) return null;
  const v = raw.trim();
  const hex = parseHexColor(v);
  if (hex) return hex;
  if (v.startsWith('var(')) {
    const close = findMatchingParen(v, 3);
    if (close < 0) return null;
    const inner = v.slice(4, close);
    const [nameRaw, ...rest] = splitTopLevel(inner);
    const name = nameRaw.trim();
    if (Object.prototype.hasOwnProperty.call(vars, name)) return resolveColor(vars[name], vars, depth + 1);
    if (rest.length) return resolveColor(rest.join(','), vars, depth + 1);
    return null;
  }
  if (v.startsWith('color-mix(')) {
    const close = findMatchingParen(v, 9);
    if (close < 0) return null;
    let inner = v.slice(10, close).trim();
    inner = inner.replace(/^in\s+srgb\s*,/i, '');
    const parts = splitTopLevel(inner).map((p) => p.trim());
    if (parts.length < 2) return null;
    const parsePart = (p) => {
      const m = p.match(/^(.*?)\s+([\d.]+)%$/);
      return m ? { color: resolveColor(m[1], vars, depth + 1), pct: parseFloat(m[2]) } : { color: resolveColor(p, vars, depth + 1), pct: null };
    };
    const a = parsePart(parts[0]); const b = parsePart(parts[1]);
    if (!a.color || !b.color) return null;
    const pa = a.pct !== null ? a.pct : (b.pct !== null ? 100 - b.pct : 50);
    const pb = b.pct !== null ? b.pct : 100 - pa;
    return [0, 1, 2].map((i) => Math.round((a.color[i] * pa + b.color[i] * pb) / 100));
  }
  const rgb = v.match(/^rgba?\(([^)]+)\)$/i);
  if (rgb) {
    const nums = rgb[1].split(',').map((n) => parseFloat(n));
    if (nums.length >= 3 && nums.slice(0, 3).every((n) => Number.isFinite(n))) {
      return nums.length === 4 ? nums : nums.slice(0, 3);
    }
  }
  return null;
}

/* ── Parser CSS mínimo (reglas con contexto @media/print) ────────────────── */
function stripComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, '');
}
function parseCssRules(css) {
  const rules = [];
  const stack = [];
  let buf = '';
  let quote = null;
  let order = 0;
  for (let i = 0; i < css.length; i++) {
    const ch = css[i];
    if (quote) {
      buf += ch;
      if (ch === quote && css[i - 1] !== '\\') quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") { quote = ch; buf += ch; continue; }
    if (ch === '{') {
      const prelude = buf.trim();
      buf = '';
      const isAt = prelude.startsWith('@');
      stack.push({
        prelude,
        kind: isAt ? 'at' : 'rule',
        inPrint: isAt && /print/.test(prelude) ? true : stack.some((f) => f.inPrint),
      });
      continue;
    }
    if (ch === '}') {
      const frame = stack.pop();
      if (frame && frame.kind === 'rule') rules.push({ selector: frame.prelude, decls: buf, inPrint: frame.inPrint, order: order++ });
      buf = '';
      continue;
    }
    buf += ch;
  }
  return rules;
}
function declValue(decls, prop) {
  let value = null;
  for (const part of decls.split(';')) {
    const idx = part.indexOf(':');
    if (idx < 0) continue;
    if (part.slice(0, idx).trim() === prop) value = part.slice(idx + 1).trim().replace(/\s*!important\s*$/, '');
  }
  return value;
}
function declVars(decls) {
  const out = {};
  for (const part of decls.split(';')) {
    const idx = part.indexOf(':');
    if (idx < 0) continue;
    const k = part.slice(0, idx).trim();
    if (k.startsWith('--')) out[k] = part.slice(idx + 1).trim();
  }
  return out;
}
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** ¿El selector es un bloque de variables "de cuerpo" (body / body.theme-x / body:is(...))? */
function varBlockThemes(selector) {
  const sel = selector.trim();
  if (sel === ':root') return { themes: [], isRoot: true, layoutClassic: false };
  const isGroups = [];
  const withoutIs = sel.replace(/:is\(([^)]*)\)/g, (m, args) => {
    args.split(',').map((a) => a.trim()).forEach((a) => { if (a.startsWith('.theme-')) isGroups.push(a.slice(1)); });
    return '';
  });
  // Sin :is grupos: solo `body` + clases theme-*/layout-* pegadas. Un espacio
  // es combinador descendiente (p.ej. `body.theme-x .menu-header` rescopa vars
  // SOLO en el header: no es el bloque de vars del tema).
  if (/[\s>+~,]/.test(withoutIs)) return null;
  if (!/^body((\.[a-z0-9-]+)+)?$/.test(withoutIs)) return null;
  const direct = [...withoutIs.matchAll(/\.theme-([a-z0-9-]+)/g)].map((m) => m[1]);
  const themes = [...direct, ...isGroups];
  if (!themes.length) return null;
  return { themes, isRoot: false, layoutClassic: /\.layout-classic/.test(sel) };
}

/** Vars efectivas de un tema: :root → bloque del tema → bloque layout-classic del tema. */
function effectiveVars(rules, theme) {
  const vars = {};
  const layered = [];
  for (const rule of rules) {
    if (rule.inPrint) continue;
    const info = varBlockThemes(rule.selector);
    if (!info) continue;
    if (info.isRoot) Object.assign(vars, declVars(rule.decls));
    else if (info.themes.includes(theme)) layered.push({ ...info, decls: rule.decls, order: rule.order });
  }
  layered.sort((a, b) => (Number(a.layoutClassic) - Number(b.layoutClassic)) || (a.order - b.order));
  for (const layer of layered) Object.assign(vars, declVars(layer.decls));
  return vars;
}

/** Sujeto (último compuesto) de cada alternativa del selector, respetando paréntesis. */
function selectorSubjects(sel) {
  const alternatives = splitTopLevel(sel);
  return alternatives.map((alt) => {
    let depth = 0; let lastBreak = -1;
    for (let i = 0; i < alt.length; i++) {
      const ch = alt[i];
      if (ch === '(') depth++;
      else if (ch === ')') depth--;
      else if (depth === 0 && (ch === ' ' || ch === '>' || ch === '+' || ch === '~')) lastBreak = i;
    }
    return alt.slice(lastBreak + 1).trim();
  });
}

/** Regla ganadora de `color` para una clase en el contexto del tema (layout-classic).
 *  La clase buscada debe ser el SUJETO del selector (descarta `.dish-price span`
 *  y pseudo-elementos `::after`, que no pintan el texto del elemento). */
function winningColor(rules, theme, className) {
  let best = null;
  const classRe = new RegExp(`\\.${escRe(className)}(?![\\w-])`);
  const themeRe = new RegExp(`\\.theme-${escRe(theme)}(?![\\w-])`);
  for (const rule of rules) {
    if (rule.inPrint) continue;
    const sel = rule.selector;
    const subjects = selectorSubjects(sel);
    if (!subjects.some((s) => classRe.test(s) && !s.includes('::'))) continue;
    const color = declValue(rule.decls, 'color');
    if (color === null) continue;
    const hasOwnTheme = themeRe.test(sel);
    const hasOtherTheme = /\.theme-[a-z0-9-]+/.test(sel) && !hasOwnTheme;
    if (hasOtherTheme) continue;
    const layouts = [...sel.matchAll(/\.layout-([a-z0-9-]+)/g)].map((m) => m[1]);
    if (layouts.length && !layouts.includes('classic')) continue;
    const rank = (hasOwnTheme ? 2 : 0) + (layouts.includes('classic') ? 1 : 0);
    if (!best || rank > best.rank || (rank === best.rank && rule.order > best.order)) {
      best = { rank, order: rule.order, color, selector: sel, decls: rule.decls };
    }
  }
  return best;
}

/* ── §1 Capa estática ────────────────────────────────────────────────────── */
function runStaticLayer(cssText) {
  const rules = parseCssRules(stripComments(cssText));
  const allThemes = [...manifest.THEME_IDS, ...EVENT_THEMES];
  const failures = [];
  for (const theme of allThemes) {
    const vars = effectiveVars(rules, theme);
    const bg = resolveColor(vars['--bg-chalkboard'], vars);
    let surface = resolveColor(vars['--surface-card'], vars);
    if (!bg || !surface) { failures.push(`${theme}: --bg-chalkboard/--surface-card no resuelven`); continue; }
    if (surface.length === 4) surface = flatten(surface, bg);
    const checks = [
      ['dish-name', surface, 4.5],
      ['dish-desc', surface, 4.5],
      ['dish-price', surface, 4.5],
      ['category-title', bg, 3.0],
    ];
    for (const [cls, bgColor, min] of checks) {
      const win = winningColor(rules, theme, cls);
      if (!win) { failures.push(`${theme} .${cls}: sin regla de color`); continue; }
      const fg = resolveColor(win.color, vars);
      if (!fg) { failures.push(`${theme} .${cls}: color no resoluble (${win.color})`); continue; }
      let bgEff = bgColor;
      if (cls === 'dish-price' || cls === 'category-title') {
        // Algunos temas pintan su propio chip de fondo en la misma regla
        // (LED de basketball): ese fondo manda sobre la tarjeta.
        const ownBgRaw = declValue(win.decls, 'background-color') || declValue(win.decls, 'background');
        const ownBg = ownBgRaw ? resolveColor(ownBgRaw, vars) : null;
        if (ownBg) bgEff = ownBg.length === 4 ? flatten(ownBg, surface) : ownBg;
      }
      const flat = fg.length === 4 ? flatten(fg, bgEff) : fg;
      let ratio = contrast(flat, bgEff);
      if (cls === 'category-title') {
        // La sección puede sentarse sobre el fondo de página o sobre la
        // superficie (ticket/smash: papel/blanco): pasa si alguna de las dos
        // superficies plausibles lee bien; el camuflaje real falla en ambas.
        const flatSurf = fg.length === 4 ? flatten(fg, surface) : fg;
        ratio = Math.max(ratio, contrast(flatSurf, surface));
      }
      if (ratio < min) failures.push(`${theme} .${cls}: ${ratio.toFixed(2)}:1 < ${min}:1 (color: ${win.color} | ${win.selector.slice(0, 60)})`);
    }
  }
  return { failures, checked: allThemes.length };
}

/* ── §2 Capa navegador (Playwright, SKIP honesto sin Chromium) ───────────── */
const BIZ_JOBS = [
  { biz: 'restaurant', slug: 'demo-restaurante', themes: manifest.CLASSIC_THEME_IDS },
  { biz: 'heladeria', slug: 'demo-heladeria', themes: manifest.HELADERIA_THEME_IDS },
  { biz: 'perfumery', slug: 'demo-perfumeria', themes: manifest.PERFUMERY_THEME_IDS },
];
function browserJobs(base) {
  const jobs = [];
  for (const j of BIZ_JOBS) for (const t of j.themes) jobs.push({ theme: t, url: `${base}/m/${j.slug}?theme=${t}`, event: false });
  jobs.push({ theme: 'wedding', url: `${base}/m/demo-evento`, event: true });
  jobs.push({ theme: 'cumple15', url: `${base}/m/demo-evento?event=cumple_15`, event: true });
  jobs.push({ theme: 'birthday', url: `${base}/m/demo-evento?event=birthday`, event: true });
  jobs.push({ theme: 'catering', url: `${base}/m/demo-evento?event=catering`, event: true });
  return jobs;
}
const MEASURE_FN = () => {
  const parse = (s) => {
    if (!s) return null;
    let m = s.match(/rgba?\(([^)]+)\)/);
    if (m) { const p = m[1].split(',').map(Number); return (p.length === 4 && p[3] === 0) ? null : p.slice(0, 3); }
    m = s.match(/color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+))?\)/);
    if (m) { if (m[4] !== undefined && Number(m[4]) === 0) return null; return [1, 2, 3].map((i) => Math.round(Number(m[i]) * 255)); }
    return null;
  };
  const effBg = (el) => {
    let node = el; let hasImage = false;
    while (node && node !== document.documentElement) {
      const cs = getComputedStyle(node);
      if (cs.backgroundImage && cs.backgroundImage !== 'none') hasImage = true;
      const c = parse(cs.backgroundColor);
      if (c) return { rgb: c, atBody: node === document.body, hasImage };
      node = node.parentElement;
    }
    return { rgb: parse(getComputedStyle(document.body).backgroundColor), atBody: true, hasImage };
  };
  const info = (sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const bg = effBg(el);
    return { fg: parse(getComputedStyle(el).color), bg: bg.rgb, atBody: bg.atBody, hasImage: bg.hasImage };
  };
  const dishesText = (document.getElementById('dishesContainer') || {}).textContent || '';
  return {
    bodyClasses: (document.body.className || '').split(/\s+/).filter(Boolean),
    // La demo de perfumería tiene horario 10:00-20:00: fuera de horario el
    // render legítimo es el aviso "Carta Fuera de Horario" sin platos. No es
    // un fallo de contraste (§1 estática cubre esas vars siempre).
    closedNotice: dishesText.includes('Fuera de Horario') || dishesText.includes('Local cerrado'),
    title: info('.restaurant-title'),
    slogan: info('.restaurant-slogan'),
    dishName: info('.dish-name'),
    dishDesc: info('.dish-desc'),
    dishPrice: info('.dish-price'),
    catTitle: info('.category-title'),
  };
};
async function runBrowserLayer(base) {
  let chromium;
  try { ({ chromium } = require('playwright')); } catch { return { skipped: 'playwright no instalado' }; }
  let browser;
  try { browser = await chromium.launch(); } catch (e) { return { skipped: `chromium no disponible (${String(e.message || e).split('\n')[0]})` }; }
  const failures = [];
  const skippedContexts = [];
  try {
    let page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    for (const job of browserJobs(base)) {
      // Navegación con UN reintento en página NUEVA: bajo carga (CI) el render
      // puede tardar y una página reutilizada tras muchas navegaciones puede
      // quedar trabada; un timeout transitorio no debe tumbar el guard (los
      // contrastes asertados son los mismos en ambos intentos).
      let data = null;
      let navErr = null;
      for (let attempt = 0; attempt < 2 && !data; attempt++) {
        try {
          if (attempt > 0) { await page.close().catch(() => {}); page = await browser.newPage({ viewport: { width: 390, height: 844 } }); }
          await page.goto(job.url, { waitUntil: 'domcontentloaded', timeout: 30000 });
          await page.waitForSelector('.restaurant-title', { timeout: 30000 });
          await page.waitForFunction(() => {
            if (document.querySelector('.dish-name')) return true;
            const t = (document.getElementById('dishesContainer') || {}).textContent || '';
            return t.includes('Fuera de Horario') || t.includes('Local cerrado');
          }, { timeout: 30000 });
          await page.waitForTimeout(800);
          data = await page.evaluate(MEASURE_FN);
        } catch (e) { navErr = e; }
      }
      try {
        if (!data) throw navErr || new Error('sin datos de medición');
        const themeClasses = data.bodyClasses.filter((c) => c.startsWith('theme-'));
        if (!data.bodyClasses.includes(`theme-${job.theme}`)) failures.push(`${job.theme}: body sin theme-${job.theme} (clases: ${themeClasses.join(' ') || 'ninguna'})`);
        if (job.event && themeClasses.length !== 1) failures.push(`${job.theme}: tema de evento debe ser la ÚNICA clase theme-* (hay: ${themeClasses.join(' ')})`);
        const solid = (o) => o && o.fg && o.bg && !o.hasImage;
        const check = (label, o, min, { skipAtBody = false } = {}) => {
          if (!o) {
            if (data.closedNotice) { skippedContexts.push(`${job.theme} ${label} (cerrado por horario)`); return; }
            failures.push(`${job.theme} ${label}: elemento ausente`); return;
          }
          if (!solid(o) || (skipAtBody && o.atBody)) { skippedContexts.push(`${job.theme} ${label}`); return; }
          const ratio = contrast(o.fg, o.bg);
          if (ratio < min) failures.push(`${job.theme} ${label}: ${ratio.toFixed(2)}:1 < ${min}:1`);
        };
        check('.dish-name', data.dishName, 4.5);
        check('.dish-desc', data.dishDesc, 4.5);
        check('.dish-price', data.dishPrice, 4.5);
        check('.category-title', data.catTitle, 3.0);
        check('.restaurant-title', data.title, 3.0, { skipAtBody: true });
        check('.restaurant-slogan', data.slogan, 4.5, { skipAtBody: true });
      } catch (e) {
        failures.push(`${job.theme}: error de navegación (${String(e.message || e).split('\n')[0]})`);
      }
    }
  } finally {
    await browser.close().catch(() => {});
  }
  return { failures, skippedContexts, checked: browserJobs(base).length };
}

/* ── Runner ──────────────────────────────────────────────────────────────── */
async function runTests() {
  console.log('🧪 Guard de contraste visual por tema (estática + navegador)...');

  // §3 Wiring primero: demos por rubro resuelven.
  for (const biz of ['restaurant', 'heladeria', 'perfumery', 'events']) {
    assert.ok(getDemoRestaurant(biz), `demo de ${biz} resoluble`);
  }
  const cssText = fs.readFileSync(path.join(ROOT, 'public/css/menu.css'), 'utf8');
  console.log('✓ Wiring: demos de los 4 rubros resuelven');

  // §1 Estática.
  const statik = runStaticLayer(cssText);
  assert.deepStrictEqual(statik.failures, [], `contraste estático:\n  ${statik.failures.join('\n  ')}`);
  console.log(`✓ §1 Estática: ${statik.checked} temas ≥ AA (name/desc/price ≥4.5, categoría ≥3.0) sobre superficie/fondo efectivos`);

  // §2 Navegador.
  const app = require('../api/index');
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  try {
    const base = `http://localhost:${server.address().port}`;
    const res = await runBrowserLayer(base);
    if (res.skipped) {
      console.log(`⚠️ §2 Navegador: SKIP (${res.skipped}) — la capa estática sigue protegiendo precios/textos`);
    } else {
      assert.deepStrictEqual(res.failures, [], `contraste en navegador:\n  ${res.failures.join('\n  ')}`);
      console.log(`✓ §2 Navegador: ${res.checked} temas medidos en Chromium (${res.skippedContexts.length} contextos sobre foto/degradé omitidos a propósito)`);
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}
module.exports = { runTests };

if (require.main === module) {
  runTests()
    .then(() => { console.log('\n✅ test-theme-visual-qa: contraste visual por tema OK'); process.exit(0); })
    .catch((err) => { console.error('\n❌ test-theme-visual-qa falló:', err.message); process.exit(1); });
}
