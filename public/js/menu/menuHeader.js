/**
 * public/js/menu/menuHeader.js
 * ────────────────────────────
 * Header del menú público (extraído de menu.js sin cambios de
 * comportamiento: misma lógica, mismas strings, mismo orden). Título,
 * layout/temas (?theme=/morph=?neon=), neón, tema de evento, itinerario,
 * hero/banner, chips (reserva/wifi/social/pago/splitter/loyalty), badge
 * abierto-cerrado, mesa ?mesa=, CTA heladería y perfumería. Todo el estado
 * de menu.js llega por `ctx`:
 * {
 *   getRestaurantData, renderWeddingItinerary, renderGuestInvite,
 *   areMenuOrdersEnabled, updateTableServiceUI
 * }
 * Sin imports fuera de public/js. Sin DOM en import (seguro en Node).
 */
import { escapeHtml } from '../utils/escapeHtmlBrowser.js';
import {
  resolveNeonAccent,
  normalizeNeonHex,
  neonHexToRgb,
  resolveIceCreamButtonStyle
} from './menuPresentation.js';
import { resolveEventTheme } from './eventGuestMode.js';
import { computeOpenStatus, getClosingCountdown } from './openStatus.js';
// Morfologías y paletas: espejo ESM generado del manifest canónico del
// backend (api/utils/themeManifest.js). La paridad la garantiza
// tests/test-theme-manifest.js; jamás editar este listado a mano.
import { LAYOUTS, LAYOUT_IDS, IMAGE_MODES, CLASSIC_THEME_IDS, HELADERIA_THEME_IDS, PERFUMERY_THEME_IDS, THEME_PAIRINGS } from './themeManifest.js';

    // === Open / Closed Real-time Status Badge (fuera de renderHeader) ===
    // Extraído del header para poder re-ejecutarse SIN re-renderizar todo:
    // el contador "Cierra en N min" debe bajar solo mientras el comensal
    // mira la carta. `renderHeader` lo llama y además arma el refresh.
    let latestBadgeCtx = null;
    let badgeRefreshTimer = null;
    let badgeVisibilityBound = false;

    function updateOpenStatusBadge(ctx) {
      latestBadgeCtx = ctx;
      const restaurant = ctx.getRestaurantData();
      const statusBadge = document.getElementById('statusOpenClosedBadge');
      if (!statusBadge) return;
      // El override manual `forceClosed` del dueño gana siempre: ni el horario
      // configurado lo reabre (feriados e imprevistos sin tocar la franja).
      if (restaurant.forceClosed === true) {
        statusBadge.style.display = 'inline-flex';
        statusBadge.style.background = 'rgba(229,62,62,0.15)';
        statusBadge.style.borderColor = 'rgba(229,62,62,0.4)';
        statusBadge.style.color = '#FC8181';
        statusBadge.innerHTML = '<span style="display:inline-block; width:8px; height:8px; border-radius:50%; background:#E53E3E; margin-right:6px;"></span> Cerrado por el momento';
      } else if (restaurant.scheduleEnabled && restaurant.scheduleActiveHours) {
        // Badge con la MISMA regla del checkout (espejo ESM openStatus):
        // rango invertido = ventana nocturna, forceClosed ya se cubrió arriba.
        const st = computeOpenStatus(restaurant, -new Date().getTimezoneOffset());
        // La franja del dueño va ESCAPADA: se inyecta en innerHTML (XSS latente cerrado).
        const hoursText = escapeHtml(restaurant.scheduleActiveHours);
        statusBadge.style.display = 'inline-flex';
        if (st.open) {
          statusBadge.style.background = 'rgba(225,169,56,0.15)';
          statusBadge.style.borderColor = 'rgba(225,169,56,0.4)';
          statusBadge.style.color = '#E1A938';
          // Contador de cierre (< 60 min y no apagado por el dueño): dice
          // "Abierto · Cierra en N min" en vez de la franja estática.
          const countdown = getClosingCountdown(restaurant, -new Date().getTimezoneOffset());
          const openText = countdown ? `Abierto · ${countdown.label}` : `Abierto (${hoursText} hs)`;
          statusBadge.innerHTML = `<span style="display:inline-block; width:8px; height:8px; border-radius:50%; background:#E1A938; margin-right:6px; box-shadow:0 0 6px #E1A938;"></span> ${openText}`;
        } else {
          statusBadge.style.background = 'rgba(229,62,62,0.15)';
          statusBadge.style.borderColor = 'rgba(229,62,62,0.4)';
          statusBadge.style.color = '#FC8181';
          statusBadge.innerHTML = `<span style="display:inline-block; width:8px; height:8px; border-radius:50%; background:#E53E3E; margin-right:6px;"></span> Cerrado (${hoursText} hs)`;
        }
      } else {
        statusBadge.style.display = 'inline-flex';
        statusBadge.style.background = 'rgba(225,169,56,0.15)';
        statusBadge.style.borderColor = 'rgba(225,169,56,0.4)';
        statusBadge.style.color = '#E1A938';
        statusBadge.innerHTML = '<span style="display:inline-block; width:8px; height:8px; border-radius:50%; background:#E1A938; margin-right:6px; box-shadow:0 0 6px #E1A938;"></span> Abierto para pedidos';
      }
    }

    function scheduleOpenStatusBadgeRefresh(ctx) {
      updateOpenStatusBadge(ctx);
      // Un solo timer: si renderHeader vuelve a correr (recarga de datos),
      // se limpia el anterior y no se acumulan intervals.
      if (badgeRefreshTimer) clearInterval(badgeRefreshTimer);
      badgeRefreshTimer = setInterval(() => {
        if (latestBadgeCtx) updateOpenStatusBadge(latestBadgeCtx);
      }, 30000);
      // Una sola vez (sin duplicar listeners): al volver a la pestaña visible,
      // el badge se refresca al instante (puede haber estado horas en background).
      if (!badgeVisibilityBound && typeof document !== 'undefined') {
        badgeVisibilityBound = true;
        document.addEventListener('visibilitychange', () => {
          if (!document.hidden && latestBadgeCtx) updateOpenStatusBadge(latestBadgeCtx);
        });
      }
    }

    function renderHeader(ctx) {
      document.title = `${ctx.getRestaurantData().name} — Menú Digital`;
      document.getElementById('restaurantName').textContent = ctx.getRestaurantData().name;
      document.getElementById('restaurantSlogan').textContent = ctx.getRestaurantData().slogan || 'Carta Gastronómica';

      // Apply Layout Morphology & Themes & Fonts to body
      const validLayouts = LAYOUT_IDS;
      const morphParam = new URLSearchParams(window.location.search).get('morph');
      let layout = ctx.getRestaurantData().layout;
      if (morphParam && validLayouts.includes(morphParam)) {
        layout = morphParam;
      }
      const validThemes = [...CLASSIC_THEME_IDS, ...HELADERIA_THEME_IDS, ...PERFUMERY_THEME_IDS];
      // GATING por rubro (espejo del sanitizer): heladería SOLO viste sus 12
      // temas y perfumería SOLO sus 2 — si el dato viene con un theme de otro
      // rubro (cuenta vieja o payload manual), se corrige en el render para
      // que el comensal siempre vea la estética de su rubro.
      const HELADERIA_ONLY = HELADERIA_THEME_IDS;
      const PERFUMERY_ONLY = PERFUMERY_THEME_IDS;
      const bizTypeForTheme = String(ctx.getRestaurantData().businessType || 'restaurant').toLowerCase();
      let effectiveTheme = ctx.getRestaurantData().theme;
      if (bizTypeForTheme === 'heladeria' && !HELADERIA_ONLY.includes(effectiveTheme)) {
        effectiveTheme = 'helado-fiesta';
      } else if (bizTypeForTheme === 'perfumery' && !PERFUMERY_ONLY.includes(effectiveTheme)) {
        effectiveTheme = 'perfu-farmacia';
      }
      // Preview ?theme=<clave> (espejo de ?morph= y ?neon=): el dueño prueba
      // estéticas desde un link sin guardar nada. Solo claves válidas, y CADA
      // rubro SOLO las suyas: el lockdown no tiene excepciones ni siquiera
      // por preview (?theme=classic en heladería → fiesta; ?theme=gamer en
      // perfumería → botica).
      const themeParam = new URLSearchParams(window.location.search).get('theme');
      if (themeParam && validThemes.includes(themeParam)) {
        const allowedForBiz = bizTypeForTheme === 'heladeria'
          ? HELADERIA_ONLY.includes(themeParam)
          : bizTypeForTheme === 'perfumery'
            ? PERFUMERY_ONLY.includes(themeParam)
            : !HELADERIA_ONLY.includes(themeParam) && !PERFUMERY_ONLY.includes(themeParam);
        if (allowedForBiz) {
          effectiveTheme = themeParam;
        }
      }
      const themeClass = validThemes.includes(effectiveTheme) ? `theme-${effectiveTheme}` : (bizTypeForTheme === 'perfumery' ? 'theme-perfu-farmacia' : 'theme-emerald');
      // PAIRING tema↔morfología (manifest): los temas con firma propia solo se
      // diseñaron para classic — en otra morfología pierden su identidad. La
      // resolución aplica SOLO en preview (?theme=/?morph=): un combo YA
      // guardado por un dueño real no se reescribe solo (su menú se respeta
      // tal cual; el pairing rige al elegir en el probador/Studio).
      if ((themeParam || morphParam) && THEME_PAIRINGS[effectiveTheme]) {
        const pairing = THEME_PAIRINGS[effectiveTheme];
        if (!pairing.layouts.includes(layout)) layout = pairing.preferred;
      }
      const layoutClass = validLayouts.includes(layout) ? `layout-${layout}` : 'layout-classic';
      document.body.className = `${themeClass} font-${ctx.getRestaurantData().themeFont || 'serif'} ${layoutClass}`;

      // === MOTOR DE PLANTILLAS: modo de imagen + sizing por popularidad
      // `?img=none|hero|grid` y `?sizing=popularity` los previsualizan sin
      // guardar (espejo de ?theme=/?morph=/?neon=). Solo se muta el objeto
      // local de vista: es preview del navegador, nunca toca el dato guardado.
      const dimParams = new URLSearchParams(window.location.search);
      const dimRestaurant = ctx.getRestaurantData();
      const imgParam = dimParams.get('img');
      if (IMAGE_MODES.includes(imgParam)) dimRestaurant.imageMode = imgParam;
      if (dimParams.get('sizing') === 'popularity') dimRestaurant.menuSizing = 'popularity';
      // Clases SOLO cuando el valor difiere del default de la morfología: el
      // default no agrega clases (cero regresión para los menús existentes).
      const layoutEntry = LAYOUTS.find((l) => l.id === layout) || LAYOUTS[0];
      if (IMAGE_MODES.includes(dimRestaurant.imageMode) && dimRestaurant.imageMode !== layoutEntry.defaultImageMode) {
        document.body.classList.add(`image-${dimRestaurant.imageMode}`);
      }
      if (dimRestaurant.menuSizing === 'popularity' && layoutEntry.menuSizing.includes('popularity')) {
        document.body.classList.add('sizing-popularity');
      }

      // === NEON ACCENT: color elegible del layout Neon Nightbar (?neon= para previsualizar)
      // El preset pone la clase neon-<clave>; el color libre (picker HEX del
      // dueño o ?neon=%23RRGGBB) lo pisa vía variables inline --neon/--neon-rgb.
      if (layoutClass === 'layout-neon') {
        const neonParam = new URLSearchParams(window.location.search).get('neon');
        const paramHex = normalizeNeonHex(neonParam);
        const baseKey = resolveNeonAccent(paramHex ? ctx.getRestaurantData().neonAccent : (neonParam || ctx.getRestaurantData().neonAccent));
        document.body.classList.add(`neon-${baseKey}`);
        const customHex = paramHex || normalizeNeonHex(ctx.getRestaurantData().neonCustomColor);
        if (customHex) {
          const customRgb = neonHexToRgb(customHex);
          try {
            document.body.style.setProperty('--neon', customHex);
            if (customRgb) document.body.style.setProperty('--neon-rgb', customRgb);
          } catch (e) {}
        } else {
          try {
            document.body.style.removeProperty('--neon');
            document.body.style.removeProperty('--neon-rgb');
          } catch (e) {}
        }
      } else {
        try {
          document.body.style.removeProperty('--neon');
          document.body.style.removeProperty('--neon-rgb');
        } catch (e) {}
      }

      // === EVENT VISUAL THEMES: Aplicar tema visual cuando businessType='events' o ?event= parámetro
      const eventThemeClass = resolveEventTheme(ctx.getRestaurantData(), window.location.search);
      if (eventThemeClass) {
        // El tema de evento REEMPLAZA al tema del local (no se suma): las reglas
        // con firma del tema guardado (p.ej. el fondo de tarjeta hardcodeado de
        // emerald en layout-classic) filtraban sobre la paleta clara del evento
        // y dejaban nombres/descripciones ilegibles (medido en navegador).
        document.body.classList.remove(themeClass);
        document.body.classList.add(eventThemeClass);
      }

      // === WEDDING ITINERARY: sección data-driven (dueño la configura en Studio)
      ctx.renderWeddingItinerary();

      // === GUEST HERO: bienvenida al invitado (solo eventos con ?invitado=)
      ctx.renderGuestInvite();

      // Render the hero image and temporarily move the existing brand/status nodes into it.
      const bannerEl = document.getElementById('menuBannerHero');
      const logoContainer = document.getElementById('restaurantLogoContainer');
      const heroStatusBadge = document.getElementById('statusOpenClosedBadge');
      const statusRow = document.querySelector('.status-pill-row');
      const restaurantTitle = document.getElementById('restaurantName');
      const restoreHeaderBranding = () => {
        if (logoContainer && restaurantTitle) restaurantTitle.parentNode.insertBefore(logoContainer, restaurantTitle);
        if (heroStatusBadge && statusRow) statusRow.insertBefore(heroStatusBadge, statusRow.firstChild);
      };
      if (bannerEl) {
        if (ctx.getRestaurantData().bannerUrl) {
          const bannerSrc = escapeHtml(ctx.getRestaurantData().bannerUrl);
          bannerEl.style.display = 'block';
          bannerEl.innerHTML = `
            <div class="menu-banner-media">
              <img src="${bannerSrc}" alt="Portada de ${escapeHtml(ctx.getRestaurantData().name)}" class="menu-banner-img" loading="eager" decoding="async" fetchpriority="high" style="aspect-ratio:16/9">
              <div class="menu-banner-overlay" aria-hidden="true"></div>
            </div>
            <div class="menu-banner-status-slot"></div>
            <div class="menu-banner-logo-slot"></div>
          `;
          bannerEl.querySelector('.menu-banner-logo-slot').append(logoContainer);
          bannerEl.querySelector('.menu-banner-status-slot').append(heroStatusBadge);
          document.body.classList.add('has-hero-banner');
          bannerEl.querySelector('.menu-banner-img').addEventListener('error', () => {
            bannerEl.style.display = 'none';
            document.body.classList.remove('has-hero-banner');
            restoreHeaderBranding();
          }, { once: true });
        } else {
          bannerEl.style.display = 'none';
          bannerEl.innerHTML = '';
          document.body.classList.remove('has-hero-banner');
          restoreHeaderBranding();
        }
      }

      if (ctx.getRestaurantData().logoUrl) {
        logoContainer.innerHTML = `
          <img src="${escapeHtml(ctx.getRestaurantData().logoUrl)}" alt="Logo" class="restaurant-logo">
        `;
      } else {
        logoContainer.innerHTML = '';
      }

      // Show or Hide Reservation Chip strictly
      const resChip = document.getElementById('reservationChip');
      if (resChip) {
        resChip.style.display = (ctx.getRestaurantData().allowReservations !== false) ? 'inline-flex' : 'none';
      }

      // Wi-Fi Chip — SOLO en mesa (2A): la clave del Wi-Fi es un dato útil únicamente
      // estando en el local. Con ?mesa=/ ?table= (QR de mesa) o invitado de evento
      // se muestra; abriendo el link a distancia (Instagram, bio) queda oculto.
      if (ctx.getRestaurantData().wifi && ctx.getRestaurantData().wifi.ssid) {
        const wifiChip = document.getElementById('wifiChip');
        const accessParams = new URLSearchParams(window.location.search);
        const isOnSiteContext = Boolean(
          accessParams.get('mesa') || accessParams.get('table') || accessParams.get('qr')
          || accessParams.get('invitado') || accessParams.get('guest')
        );
        if (isOnSiteContext) {
          wifiChip.style.display = 'inline-flex';
          document.getElementById('wifiSsidDisplay').textContent = ctx.getRestaurantData().wifi.ssid;
          document.getElementById('wifiPassDisplay').textContent = ctx.getRestaurantData().wifi.password || '(Sin clave)';
        } else {
          wifiChip.style.display = 'none';
        }
      }

      // Instagram Link Chip
      const instaChip = document.getElementById('instagramChip');
      if (instaChip) {
        if (ctx.getRestaurantData().instagram) {
          instaChip.style.display = 'inline-flex';
          instaChip.href = `https://instagram.com/${ctx.getRestaurantData().instagram.replace('@', '')}`;
          document.getElementById('instagramText').textContent = `@${ctx.getRestaurantData().instagram.replace('@', '')}`;
        } else {
          instaChip.style.display = 'none';
        }
      }

      // Google Reviews / Smart Feedback Chip (shows if googleReview URL is configured)
      const gReviewChip = document.getElementById('googleReviewChip');
      if (gReviewChip) {
        gReviewChip.style.display = ctx.getRestaurantData().googleReview ? 'inline-flex' : 'none';
      }

      // Coupon Box Visibility Control
      const couponBox = document.getElementById('couponSectionBox');
      if (couponBox) {
        couponBox.style.display = (ctx.getRestaurantData().allowCoupons !== false) ? 'block' : 'none';
      }

      // Phone & Address
      if (ctx.getRestaurantData().phone) {
        const pChip = document.getElementById('phoneChip');
        pChip.style.display = 'inline-flex';
        document.getElementById('phoneText').textContent = ctx.getRestaurantData().phone;
      }

      // Announcement Banner
      const banner = document.getElementById('announcementBanner');
      const bannerText = document.getElementById('announcementBannerText');
      if (banner && bannerText) {
        if (ctx.getRestaurantData().announcement && ctx.getRestaurantData().announcement.trim()) {
          banner.style.display = 'flex';
          bannerText.textContent = `📢 ${ctx.getRestaurantData().announcement.trim()}`;
        } else {
          banner.style.display = 'none';
        }
      }

      // Pago online del comensal (SOLO si el dueño lo habilitó).
      // Si el interruptor está apagado, la opción de pago online se elimina
      // del select y nunca se muestra el box de cobro.
      const onlinePayOpt = document.getElementById('payOptionOnline');
      if (onlinePayOpt && ctx.getRestaurantData().allowOnlinePayment !== true) {
        onlinePayOpt.remove();
        const paySelect = document.getElementById('orderPayment');
        if (paySelect && String(paySelect.value).includes('Mercado Pago')) paySelect.value = 'Efectivo';
      }
      const payBox = document.getElementById('externalPaymentBox');
      if (payBox) payBox.style.display = 'none';

      // Bill Splitter Feature Check
      const billSplitterSection = document.getElementById('billSplitterSection');
      if (billSplitterSection) {
        billSplitterSection.style.display = (ctx.getRestaurantData().allowBillSplitter !== false) ? 'block' : 'none';
      }

      // Open / Closed Real-time Status Badge (función propia: se re-ejecuta
      // cada 30 s y al volver visible sin re-renderizar todo el header).
      scheduleOpenStatusBadgeRefresh(ctx);

      // Auto-detect Mesa / Table Query Param (?mesa=N or ?table=N): prefill de
      // mesa + auto-conexión al grupo. La visibilidad del FAB la gobierna
      // updateTableServiceUI (contexto de mesa + flags del dueño).
      const urlParams = new URLSearchParams(window.location.search);
      const mesaParam = urlParams.get('mesa') || urlParams.get('table');

      if (mesaParam) {
        const orderTable = document.getElementById('orderTable');
        const waiterTableNum = document.getElementById('waiterTableNum');
        if (orderTable && !orderTable.value) orderTable.value = `Mesa ${mesaParam}`;
        if (waiterTableNum && !waiterTableNum.value) waiterTableNum.value = `Mesa ${mesaParam}`;

        // Auto-conectar dispositivos de la mesa al Pedido Grupal en Tiempo Real
        // (solo con pedidos habilitados: en vitrina no hay nada que consolidar).
        if (ctx.areMenuOrdersEnabled() && typeof window.initGroupCartManager === 'function') {
          window.initGroupCartManager();
        }
      }
      ctx.updateTableServiceUI();

      // Loyalty Points Chip Visibility Control
      const loyaltyChip = document.getElementById('loyaltyChip');
      if (loyaltyChip) {
        loyaltyChip.style.display = (ctx.getRestaurantData().allowLoyaltyPoints === true) ? 'inline-flex' : 'none';
      }

      // Vertical / Special Features Visibility Control (Heladería & Perfumería)
      // Strictly modular by businessType: restaurants and events do not have ice cream or perfumery enabled
      // isHeladeria: el backend normaliza 'heladeria' y define allowIceCreamWizard (true por
      // defecto; ver normalizeRestaurantBusinessType en src/db/db.js). El flag es la señal
      // real: un `false` explícito del dueño apaga el asistente aunque el rubro sea heladería.
      const isHeladeria = ctx.getRestaurantData().allowIceCreamWizard === true;
      const isPerfumeria = ['perfumery', 'perfumeria'].includes(ctx.getRestaurantData().businessType) && ctx.getRestaurantData().allowPerfumery !== false;

      // CTA protagonista de heladería: ÚNICO acceso al armador (se eliminó el botón
      // duplicado de la barra de accesos). El texto es configurable por el dueño
      // (restaurant.iceCreamBuilderLabel); si está vacío, queda el default del HTML.
      const iceCreamHero = document.getElementById('iceCreamHeroCTA');
      if (iceCreamHero) {
        // Vitrina: sin pedidos no hay nada que armar (el CTA lleva al wizard).
        const ordersOn = typeof areMenuOrdersEnabled === 'function' ? ctx.areMenuOrdersEnabled() : true;
        iceCreamHero.style.display = (isHeladeria && ordersOn) ? 'flex' : 'none';
        const heroLabel = document.getElementById('iceCreamHeroLabel');
        if (heroLabel) {
          const customLabel = String(ctx.getRestaurantData().iceCreamBuilderLabel || '').trim();
          heroLabel.textContent = customLabel || 'Armá tu helado a medida';
        }
        // Estilo del botón elegido por el dueño (6 variantes premium de heladería).
        // Se resetean las clases style-* anteriores para no acumular estilos.
        try {
          const btnStyle = resolveIceCreamButtonStyle(ctx.getRestaurantData().iceCreamButtonStyle);
          iceCreamHero.classList.remove('style-clasico', 'style-fiesta', 'style-premium', 'style-tropical', 'style-nube', 'style-noche');
          iceCreamHero.classList.add(`style-${btnStyle}`);
          iceCreamHero.dataset.iceStyle = btnStyle;
        } catch (e) {}
      }

      const btnPerf = document.getElementById('btnTogglePerfumeryMode');
      if (btnPerf) {
        btnPerf.style.display = isPerfumeria ? 'inline-flex' : 'none';
      }

      const specialBar = document.getElementById('specialActionsBar');
      if (specialBar) {
        specialBar.style.display = isPerfumeria ? 'flex' : 'none';
      }

      if (ctx.getRestaurantData().address) {
        const aChip = document.getElementById('addressChip');
        aChip.style.display = 'inline-flex';
        document.getElementById('addressText').textContent = ctx.getRestaurantData().address;
      }

      // === NEW: Loyalty Top Banner Visibility ===
      const loyaltyBanner = document.getElementById('loyaltyTopBanner');
      if (loyaltyBanner) {
        loyaltyBanner.style.display = (ctx.getRestaurantData().allowLoyaltyPoints === true) ? 'flex' : 'none';
      }

      // === NEW: Header Social Links ===
      const hdrWa = document.getElementById('hdrSocialWa');
      const hdrIg = document.getElementById('hdrSocialIg');
      const hdrFb = document.getElementById('hdrSocialFb');
      const hdrTk = document.getElementById('hdrSocialTk');

      if (hdrWa) {
        if (ctx.getRestaurantData().phone) {
          hdrWa.style.display = 'inline-flex';
        } else {
          hdrWa.style.display = 'none';
        }
      }
      if (hdrIg) {
        if (ctx.getRestaurantData().instagram) {
          hdrIg.href = `https://instagram.com/${ctx.getRestaurantData().instagram.replace('@', '')}`;
          hdrIg.style.display = 'inline-flex';
        } else {
          hdrIg.style.display = 'none';
        }
      }
      if (hdrFb) {
        if (/^https?:\/\//i.test(ctx.getRestaurantData().facebook || '')) {
          hdrFb.href = ctx.getRestaurantData().facebook;
          hdrFb.style.display = 'inline-flex';
        } else {
          hdrFb.style.display = 'none';
        }
      }
      if (hdrTk) {
        if (/^https?:\/\//i.test(ctx.getRestaurantData().tiktok || '')) {
          hdrTk.href = ctx.getRestaurantData().tiktok;
          hdrTk.style.display = 'inline-flex';
        } else {
          hdrTk.style.display = 'none';
        }
      }
      const hdrX = document.getElementById('hdrSocialX');
      if (hdrX) {
        if (/^https?:\/\//i.test(ctx.getRestaurantData().x || '')) {
          hdrX.href = ctx.getRestaurantData().x;
          hdrX.style.display = 'inline-flex';
        } else {
          hdrX.style.display = 'none';
        }
      }

      // === NEW: Delivery time chip ===
      const dtText = document.getElementById('deliveryTimeText');
      if (dtText) {
        dtText.textContent = ctx.getRestaurantData().deliveryTime || '30 - 45min.';
      }
      const dtChip = document.getElementById('deliveryTimeChip');
      if (dtChip) {
        dtChip.style.display = ctx.getRestaurantData().deliveryTime ? 'inline-flex' : 'none';
      }

      // === NEW: Minimum Order Chip ===
      const moChip = document.getElementById('minOrderChip');
      const moText = document.getElementById('minOrderText');
      if (moChip && moText) {
        if (ctx.getRestaurantData().minOrder && ctx.getRestaurantData().minOrder > 0) {
          moChip.style.display = 'inline-flex';
          moText.textContent = `$U ${ctx.getRestaurantData().minOrder}`;
        } else {
          moChip.style.display = 'none';
        }
      }
    }
export { renderHeader };
