/**
 * api/utils/coverPageRenderer.js
 * ──────────────────────────────
 * Módulo PURO para renderizar HTML de la portada.
 * Cero I/O, cero requires de src/db, routes o middleware.
 * Devuelve strings de HTML escapadas listas para insertar en el SSR.
 */

const escapeHtml = require('./escapeHtml');

// ── Plantilla HTML de la portada ────────────────────────────────────────

/**
 * Construye el HTML completo de la portada pública.
 * @param {object} vm - view model de buildCoverPageViewModel
 * @param {string} themeClass - clase CSS del tema (ej: theme-emerald, theme-neon)
 * @returns {string} HTML listo para servir
 */
function renderCoverPage(vm, themeClass = 'theme-emerald') {
  if (!vm) return '';

  const coverImageHtml = vm.coverImage
    ? `<img src="${escapeHtml(vm.coverImage)}" alt="${escapeHtml(`Portada de ${vm.restaurantName}`)}" class="cover-hero-img" loading="lazy" decoding="async" width="1200" height="675">`
    : `<div class="cover-hero-placeholder">${escapeHtml('Imagen de portada')}</div>`;

  const valuesHtml = vm.values.length
    ? `<div class="cover-values">${vm.values.map(v => `<span class="cover-value-pill ${escapeHtml(v.badgeClass)}">${escapeHtml(v.text)}</span>`).join('')}</div>`
    : '';

  const storyHtml = vm.story
    ? `<p class="cover-story">${escapeHtml(vm.story)}</p>`
    : '';

  const whatsappHtml = vm.whatsappHref
    ? `<a href="${escapeHtml(vm.whatsappHref)}" class="cover-whatsapp" target="_blank" rel="noopener">💬 Pedir por WhatsApp</a>`
    : '';

  const locationsHtml = vm.locations.length
    ? `<h3 class="cover-locations-title">Sucursales</h3>
      <div class="cover-locations">
        ${vm.locations.map(loc => `
          <div class="cover-location">
            <strong>${escapeHtml(loc.name)}</strong><br>
            ${escapeHtml(loc.address)}<br>
            ${loc.phone ? escapeHtml(loc.phone) + '<br>' : ''}
            <a href="${escapeHtml(loc.menuHref)}" class="cover-location-btn">Ver menú →</a>
          </div>
        `).join('')}
      </div>`
    : '';

  const statusBadge = vm.status
    ? `<span class="cover-badge cover-badge--${vm.status.badgeClass}">
        ${vm.status.isOpen === true ? '🟢' : vm.status.isOpen === false ? '🔴' : '⚪'} ${escapeHtml(vm.reason || vm.status.reason)}
       </span>`
    : '';

  const metaHtml = `
    <div class="cover-meta">
      ${vm.locations.length ? `<span>${vm.locations.length} sucursal${vm.locations.length !== 1 ? 'es' : ''}</span>` : ''}
    </div>
  `;

  return `<!DOCTYPE html>
<html lang="es" class="${escapeHtml(themeClass)}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  ${vm.noindex ? '<meta name="robots" content="noindex,follow">' : ''}
  <meta property="og:title" content="${escapeHtml(vm.title)}">
  <meta property="og:description" content="${escapeHtml(vm.description)}">
  ${vm.coverImage ? `<meta property="og:image" content="${escapeHtml(vm.coverImage)}">` : ''}
  <title>${escapeHtml(vm.title)}</title>
  <link rel="canonical" href="${escapeHtml(vm.canonical)}">
  <link rel="stylesheet" href="/css/coverPage.css">
  <script type="module" src="/js/coverPage/coverPage.js"></script>
</head>
<body>
  <a href="${escapeHtml(vm.skipHref)}" class="cover-skip">Saltar al menú</a>

  <div class="cover-page">
    <section class="cover-hero">
      ${coverImageHtml}
      <div class="cover-overlay">
        <div class="cover-header">
          ${statusBadge}
          <a href="${escapeHtml(vm.skipHref)}" class="cover-skip-btn">Saltar a menú</a>
        </div>
        <div class="cover-body">
          <h1 class="cover-title">${escapeHtml(vm.restaurantName)}</h1>
          ${vm.slogan ? `<p class="cover-slogan">${escapeHtml(vm.slogan)}</p>` : ''}
          ${valuesHtml}
          ${storyHtml}
          <div class="cover-actions">
            <a href="${escapeHtml(vm.ctaHref)}" class="cover-cta-primary">${escapeHtml(vm.ctaText)}</a>
            ${whatsappHtml ? `<a href="${escapeHtml(vm.whatsappHref)}" class="cover-cta-whatsapp" target="_blank" rel="noopener">💬 Pedir por WhatsApp</a>` : ''}
          </div>
        </div>
        <div class="cover-meta">
          ${metaHtml}
        </div>
      </div>
    </section>

    ${locationsHtml ? `
    <div class="cover-locations-wrapper">
      <div class="cover-container">
        ${locationsHtml}
      </div>
    </div>
    ` : ''}
  </div>
</body>
</html>`;
}

module.exports = {
  renderCoverPage
};
