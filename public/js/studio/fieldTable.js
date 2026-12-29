// public/js/studio/fieldTable.js
// Motor genérico load/collect de campos escalares del Studio.
//
// Antes, `updateLiveState` (collect: DOM → estado) y `renderStudioUI`
// (load: estado → DOM) eran dos funciones espejo de ~400 líneas cada una,
// con el pintado de sliders repetido ~40 veces. Ahora ambos sentidos
// consumen UNA tabla de campos (`STUDIO_FIELDS` en studio.js): cada fila
// declara elemento, clave de estado, tipo y transformaciones; el motor
// aplica la fila en un sentido u otro. Un campo nuevo = una fila.
//
// El motor es puro respecto del DOM: recibe el accesorio `el(id)` y el
// objeto de estado, así que se testea con un DOM falso (ver
// tests/test-frontend-structure.js §I). Lo que NO es un campo escalar
// (geolocalización con último válido, pairing tema↔morfología, configs
// anidadas con saneo propio, filas repetibles) queda imperativo en
// studio.js, en los mismos landmarks de siempre.

export function getPath(obj, path) {
  return path.split('.').reduce((acc, k) => (acc == null ? acc : acc[k]), obj);
}

export function setPath(obj, path, value) {
  const parts = path.split('.');
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    const k = parts[i];
    if (typeof cur[k] !== 'object' || cur[k] === null) cur[k] = {};
    cur = cur[k];
  }
  cur[parts[parts.length - 1]] = value;
}

/** Pinta el slider de un toggle (verde encendido / gris apagado, salvo onColor). */
export function paintToggleSlider(el, sliderId, checked, onColor = '#38A169') {
  if (!sliderId) return;
  const slider = el(sliderId);
  if (slider) slider.style.backgroundColor = checked ? onColor : '#2a3a33';
}

function paintFor(field, el, checked, paint) {
  if (field.slider) paint(el, field.slider, checked, field.onColor);
}

/**
 * Collect: DOM → estado. `fields` = filas de la tabla (subconjunto por segmento).
 * Una fila sin elemento en el DOM se salta (no pisa el estado guardado).
 */
export function collectFields(fields, el, state, paint = paintToggleSlider) {
  for (const f of fields) {
    const node = el(f.id);
    if (!node) continue;
    if (f.kind === 'toggle') {
      const checked = node.checked === true;
      setPath(state, f.key, checked);
      paintFor(f, el, checked, paint);
    } else if (f.kind === 'number') {
      const v = f.parse ? f.parse(node.value) : (parseInt(node.value, 10) || f.fallback || 0);
      if (v !== undefined) setPath(state, f.key, v);
    } else if (f.kind === 'select') {
      let v = String(node.value || '');
      if (f.collectTransform) v = f.collectTransform(v, state);
      else if (f.allowlist) v = f.allowlist.includes(v) ? v : (f.fallback || '');
      else v = v || f.fallback || '';
      setPath(state, f.key, v);
    } else { // text
      let v = node.value == null ? '' : String(node.value);
      if (f.trim) v = v.trim();
      if (f.slice) v = v.slice(0, f.slice);
      if (f.collectTransform) v = f.collectTransform(v, state);
      setPath(state, f.key, v || f.fallback || '');
    }
  }
}

/**
 * Load: estado → DOM. El modo de lectura de un toggle es parte de la fila:
 *  - 'strict'   → checked = valor === true        (default apagado)
 *  - 'notFalse' → checked = valor !== false       (default encendido)
 *  - 'truthy'   → checked = !!valor
 *  - checkedValue(state) → override completo (defaults por rubro, etc.)
 */
export function loadFields(fields, el, state, paint = paintToggleSlider) {
  for (const f of fields) {
    const node = el(f.id);
    if (!node) continue;
    const value = getPath(state, f.key);
    if (f.kind === 'toggle') {
      const checked = f.checkedValue
        ? f.checkedValue(value, state) === true
        : f.loadMode === 'notFalse' ? value !== false : f.loadMode === 'truthy' ? !!value : value === true;
      node.checked = checked;
      paintFor(f, el, checked, paint);
    } else if (f.kind === 'select') {
      node.value = f.loadTransform ? f.loadTransform(value, state) : (value || f.fallback || '');
    } else if (f.kind === 'number') {
      const v = f.loadTransform ? f.loadTransform(value, state) : (value ?? f.loadFallback ?? '');
      node.value = v;
    } else { // text
      node.value = f.loadTransform ? f.loadTransform(value, state) : (value ?? f.loadFallback ?? '');
    }
  }
}
