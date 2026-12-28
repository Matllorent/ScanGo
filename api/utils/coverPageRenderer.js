/**
 * api/utils/coverPageRenderer.js
 * ──────────────────────────────
 * Módulo PURO para renderizar HTML de la portada.
 * Cero I/O, cero requires de src/db, routes o middleware.
 * Devuelve strings de HTML escapadas listas para insertar en el SSR.
 *
 * La página carga EL MISMO sistema visual que el menú (fuentes self-hosted +
 * menu.css + coverPage.css) con la clase de tema en <body>, así la portada
 * hereda la paleta/fondo/tipografía reales de cada tema (facetas emerald,
 * cancha basketball, botica perfu…) sin duplicar 35 paletas acá.
 *
 * Estructura (poster clásico de restaurante):
 *   hero con foto a todo ancho (fade al fondo del tema) + pill de estado +
 *   UN solo "Saltar al menú" → logo medallón sobre el borde → título →
 *   eslogan → valores → historia → CTAs → línea de meta → sucursales.
 * El texto NUNCA va sobre la foto (legibilidad garantizada en todos los
 * temas): la foto es solo imagen, el contenido vive sobre el fondo del tema.
 */

const escapeHtml = require('./escapeHtml');
const { resolveCoverPageThemeClass } = require('./coverPage');

function safeJsonLd(obj) {
  // JSON-LD: stringify y neutralizar '<' para que ningún dato del dueño
  // pueda cerrar el <script> (mismo criterio que seoSolutions.safeJsonLd).
  return JSON.stringify(obj).replace(/</g, '\\u003c');
}

/**
 * Construye el HTML completo de la portada pública.
 * @param {object} vm - view model de buildCoverPageViewModel
 * @param {string} [themeClass] - override opcional de la clase de tema
 * @returns {string} HTML listo para servir
 */
function renderCoverPage(vm, themeClass) {
  if (!vm) return '';

  const theme = themeClass || vm.themeClass || resolveCoverPageThemeClass(vm.theme);
  const name = vm.restaurantName || 'Mi restaurante';

  const coverPos = ['center', 'top', 'bottom', 'left', 'right'].includes(vm.coverImagePosition) ? vm.coverImagePosition : 'center';
  const coverImageHtml = vm.coverImage
    ? `<img src="${escapeHtml(vm.coverImage)}" alt="${escapeHtml(`Portada de ${name}`)}" class="cover-hero-img" style="object-position:${coverPos}" fetchpriority="high" decoding="async" width="1200" height="675">`
    : `<div class="cover-hero-placeholder" aria-hidden="true"></div>`;

  // Badge de estado: punto CSS (sin emoji) + texto real. `position` en el hero.
  const statusBadge = vm.status
    ? `<span class="cover-badge cover-badge--${escapeHtml(vm.status.badgeClass)}"><span class="cover-badge-dot" aria-hidden="true"></span>${escapeHtml(vm.status.reason)}</span>`
    : '';

  const valuesHtml = (vm.values && vm.values.length)
    ? `<div class="cover-values">${vm.values.map(v => `<span class="cover-value-pill">${escapeHtml(v.text)}</span>`).join('')}</div>`
    : '';

  const storyHtml = vm.story
    ? `<p class="cover-story">${escapeHtml(vm.story)}</p>`
    : '';

  const demoNoteHtml = vm.isDemo
    ? `<p class="cover-demo-note">Demo navegable · Datos de ejemplo, no es un local real</p>`
    : '';

  const logoHtml = vm.logoUrl
    ? `<img class="cover-logo" src="${escapeHtml(vm.logoUrl)}" alt="" width="112" height="112">`
    : '';

  const whatsappHtml = vm.whatsappHref
    ? `<a href="${escapeHtml(vm.whatsappHref)}" class="cover-cta-whatsapp" target="_blank" rel="noopener">Pedir por WhatsApp</a>`
    : '';

  // Línea de meta discreta: solo las piezas que existen (sin inventar datos).
  // La ciudad no se repite si la dirección ya la incluye ("…1409, Montevideo").
  const address = vm.address || '';
  const city = vm.city && !address.toLowerCase().includes(vm.city.toLowerCase()) ? vm.city : '';
  const metaParts = [
    address,
    city,
    vm.scheduleText ? `Horario: ${vm.scheduleText} hs` : '',
    vm.closingLabel || '',
    (vm.locations && vm.locations.length)
      ? `${vm.locations.length} sucursal${vm.locations.length !== 1 ? 'es' : ''}`
      : ''
  ].filter(Boolean);
  const directionsHtml = vm.directionsHref
    ? `<a href="${escapeHtml(vm.directionsHref)}" class="cover-directions-link" target="_blank" rel="noopener">Cómo llegar</a>`
    : '';
  const metaHtml = (metaParts.length || directionsHtml)
    ? `<p class="cover-meta-line">${metaParts.map(p => escapeHtml(p)).join(' · ')}${metaParts.length && directionsHtml ? ' · ' : ''}${directionsHtml}</p>`
    : '';

  const socialsHtml = (vm.socials && vm.socials.length)
    ? `<p class="cover-socials">${vm.socials.map(s => `<a href="${escapeHtml(s.href)}" target="_blank" rel="noopener">${escapeHtml(s.label)}</a>`).join(' · ')}</p>`
    : '';

  const highlightsHtml = (vm.highlights && vm.highlights.length)
    ? `
    <section class="cover-highlights-section" aria-labelledby="coverHighlightsTitle">
      <h2 id="coverHighlightsTitle" class="cover-locations-title">Destacados de la casa</h2>
      <div class="cover-highlights">
        ${vm.highlights.map(d => `
          <a class="cover-highlight-card" href="${escapeHtml(d.href)}">
            <img class="cover-highlight-img" src="${escapeHtml(d.photoUrl)}" alt="" loading="lazy" decoding="async" width="640" height="360">
            <span class="cover-highlight-name">${escapeHtml(d.name)}</span>
            ${d.priceLabel ? `<span class="cover-highlight-price">${escapeHtml(d.priceLabel)}</span>` : ''}
          </a>`).join('')}
      </div>
    </section>`
    : '';

  const locationsHtml = (vm.locations && vm.locations.length)
    ? `
    <section class="cover-locations-section" aria-labelledby="coverLocationsTitle">
      <h2 id="coverLocationsTitle" class="cover-locations-title">Sucursales</h2>
      <div class="cover-locations">
        ${vm.locations.map(loc => `
          <article class="cover-location">
            <h3 class="cover-location-name">${escapeHtml(loc.name)}</h3>
            ${loc.address ? `<p class="cover-location-address">${escapeHtml(loc.address)}</p>` : ''}
            ${loc.phone ? `<p class="cover-location-phone">${loc.phoneHref ? `<a href="${escapeHtml(loc.phoneHref)}">${escapeHtml(loc.phone)}</a>` : escapeHtml(loc.phone)}</p>` : ''}
            <a href="${escapeHtml(loc.menuHref)}" class="cover-location-btn" data-cover-nav>Ver menú de esta sucursal →</a>
          </article>`).join('')}
      </div>
    </section>`
    : '';

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(vm.title)}</title>
  <meta name="description" content="${escapeHtml(vm.description)}">
  ${vm.noindex ? '<meta name="robots" content="noindex,follow">' : ''}
  <meta property="og:type" content="website">
  <meta property="og:title" content="${escapeHtml(vm.title)}">
  <meta property="og:description" content="${escapeHtml(vm.description)}">
  <meta property="og:url" content="${escapeHtml(vm.url || vm.canonical)}">
  ${vm.coverImage ? `<meta property="og:image" content="${escapeHtml(vm.coverImage)}">` : ''}
  <link rel="canonical" href="${escapeHtml(vm.canonical)}">
  ${vm.logoUrl ? `<link rel="icon" href="${escapeHtml(vm.logoUrl)}">` : ''}
  <link rel="stylesheet" href="/fonts/fonts.css">
  <link rel="stylesheet" href="/fonts/extended.css">
  <link rel="stylesheet" href="/css/menu.css">
  <link rel="stylesheet" href="/css/coverPage.css">
  ${vm.jsonLd ? `<script type="application/ld+json">${safeJsonLd(vm.jsonLd)}</script>` : ''}
  <script type="module" src="/js/coverPage/coverPage.js"></script>
</head>
<body class="${escapeHtml([theme, vm.layoutClass || 'layout-classic', vm.neonClass || ''].filter(Boolean).join(' '))}"${vm.neonStyleVars ? ` style="${escapeHtml(vm.neonStyleVars)}"` : ''}>
  <main class="cover-page">
    <section class="cover-hero">
      <a href="${escapeHtml(vm.skipHref)}" class="cover-skip" data-cover-nav>Saltar al menú <span aria-hidden="true">→</span></a>
      ${statusBadge}
      ${coverImageHtml}
      <div class="cover-hero-fade" aria-hidden="true"></div>
    </section>

    <div class="cover-main">
      ${logoHtml}
      <h1 class="cover-title">${escapeHtml(name)}</h1>
      ${vm.slogan ? `<p class="cover-slogan">${escapeHtml(vm.slogan)}</p>` : ''}
      ${demoNoteHtml}
      ${valuesHtml}
      ${storyHtml}
      <div class="cover-actions">
        <a href="${escapeHtml(vm.ctaHref)}" class="cover-cta-primary" data-cover-nav>${escapeHtml(vm.ctaText)}</a>
        ${whatsappHtml}
      </div>
      ${metaHtml}
      ${socialsHtml}
    </div>

    ${highlightsHtml}
    ${locationsHtml}
  </main>
</body>
</html>`;
}

module.exports = {
  renderCoverPage,
  safeJsonLd
};
