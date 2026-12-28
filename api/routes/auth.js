const express = require('express');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const fs = require('fs');
const path = require('path');
const { OAuth2Client } = require('google-auth-library');
const db = require('../../src/db/db');
const emailService = require('../services/email');
const { hashPassword, comparePassword } = require('../utils/hash');
const { registerSchema, loginSchema, deviceLoginSchema, validateBody } = require('../middleware/validation');
const { getSupabaseClient } = require('../utils/supabase');
const { successResponse, errorResponse } = require('../utils/response');
const AppError = require('../utils/AppError');
const { checkSubscriptionKillSwitch } = require('../middleware/killSwitch');
const { authMiddleware, authenticateRequest } = require('../middleware/auth');
const { loginLimiter, registerLimiter } = require('../middleware/rateLimits');
const { stripPrivilegedFields } = require('../utils/stripPrivilegedFields');
const { sanitizeRefSlug } = require('../utils/viralRef');
const { isDemoSlug } = require('../utils/demoRestaurants');

const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), 'data');
const RESET_TOKENS_FILE = path.join(DATA_DIR, 'reset_tokens.json');
const readJson = (file, def) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return def; } };

const router = express.Router();

/**
 * Resuelve el local del usuario esperando la hidratación cloud (cold start de
 * Vercel). Un null es "no tiene local"; un fallo de Supabase es 503: nunca se
 * responde null ante un error de infraestructura porque el Studio lo tomaría
 * como usuario nuevo y ofrecería crear/guardar un local vacío.
 */
async function loadRestaurantForSession(userId) {
  try {
    return await db.lazyLoadRestaurantByUserId(userId);
  } catch (e) {
    if (e && e.code === 'RESTAURANT_LOAD_FAILED') {
      throw new AppError(
        'No pudimos cargar tu local en este momento. Reintentá en unos segundos.',
        503,
        'RESTAURANT_LOAD_FAILED'
      );
    }
    throw e;
  }
}

if (process.env.NODE_ENV === 'production' && !process.env.JWT_SECRET) {
  throw new Error('FATAL: JWT_SECRET debe estar definido en el entorno de producción para garantizar la seguridad');
}

const JWT_SECRET = process.env.JWT_SECRET || 'dev_secret_menu_pizarron_2026';

const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax',
  maxAge: 7 * 24 * 3600 * 1000 // 7 días: acompaña a expiresIn '7d' del JWT
};

const { revokeJti } = require('../utils/tokenRevocation');
const { issueDeviceToken, listDeviceTokens, revokeDeviceToken, revokeAllUserDevices } = require('../utils/deviceTokens');
const { fetchWithTimeout } = require('../utils/fetchWithTimeout');
const { timingSafeEqualHex } = require('../utils/adminSession');

/**
 * Emite un JWT de sesión revocable: jti (logout puntual) + pwdTs
 * (toda la sesión muere si la clave cambia, en todas las instancias).
 */
function mintSessionToken(user) {
  return jwt.sign(
    {
      userId: user.id,
      email: user.email,
      jti: crypto.randomUUID(),
      pwdTs: user.updatedAt || user.createdAt || null
    },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
}

/**
 * Vista pública del usuario: NUNCA viaja el hash, los flags internos del
 * outbox cloud (`_cloudPending`) ni el marcador de tombstone.
 */
function publicUser(user) {
  if (!user) return null;
  const {
    password: _password,
    _cloudPending: _pending,
    _cloudPendingAt: _pendingAt,
    deleted: _deleted,
    deletedAt: _deletedAt,
    ...safe
  } = user;
  return safe;
}

/**
 * Alta/login unificado desde un perfil verificado de Google. Lo comparten
 * POST /api/auth/google (GIS) y el callback del flujo redirect (mobile),
 * así el email_verified, la carta starter y el email de bienvenida son UNA
 * sola lógica (cero drift entre los dos caminos).
 */
async function upsertGoogleUser(googleProfile, requestedType, requestedRestaurantName) {
  const email = googleProfile.email.trim().toLowerCase();

  // Lookup FRESCO: una réplica con el usuario viejo en su JSON no puede
  // autenticar una cuenta borrada en otra (P0-2).
  const lookup = await db.getUserByEmailFresh(email);
  if (!lookup.ok) {
    throw new AppError('No pudimos verificar tu cuenta en este momento. Reintentá en unos segundos.', 503, 'USER_LOOKUP_UNAVAILABLE');
  }
  let user = lookup.user;
  // Espera la hidratación del local (cold start): sin esto el login Google
  // crearía un segundo restaurante para el mismo dueño.
  let restaurant = user ? await loadRestaurantForSession(user.id) : null;

  const isNewUser = !user;
  if (!user) {
    const randomPassword = crypto.randomBytes(48).toString('hex');
    try {
      user = await db.createUser({
        id: 'usr_' + Date.now() + '_' + crypto.randomBytes(4).toString('hex'),
        email,
        password: await hashPassword(randomPassword),
        name: String(googleProfile.name || 'Responsable').slice(0, 80),
        email_confirmed_at: new Date().toISOString()
      });
    } catch (e) {
      // Carrera de dos logins Google simultáneos: el que perdió reusa la
      // cuenta que ganó en vez de duplicarla.
      if (e && e.code === 'EMAIL_ALREADY_EXISTS') {
        const again = await db.getUserByEmailFresh(email);
        if (again.ok && again.user) user = again.user;
        else throw new AppError('El email ya está registrado', 409, 'EMAIL_ALREADY_EXISTS');
      } else if (e && e.code === 'USER_LOOKUP_UNAVAILABLE') {
        throw new AppError('No pudimos verificar tu email en este momento. Reintentá en unos segundos.', 503, 'USER_LOOKUP_UNAVAILABLE');
      } else {
        throw e;
      }
    }
  }

  // Si el usuario se resolvió en la carrera del alta, su local también hay que
  // resolverlo antes de decidir si hace falta crear uno.
  if (user && !restaurant) {
    restaurant = await loadRestaurantForSession(user.id);
  }

  if (!restaurant) {
    const displayName = googleProfile.name || 'Responsable';
    const restaurantNameFinal = requestedRestaurantName || String(`Mi local (${displayName})`).slice(0, 80);
    restaurant = await db.saveRestaurant(user.id, {
      name: restaurantNameFinal,
      bizName: restaurantNameFinal,
      businessType: requestedType,
      currency: '$',
      theme: defaultThemeForBusinessType(requestedType),
      iceCreamButtonStyle: defaultIceCreamButtonStyleFor(requestedType),
      iceCreamBuilderLabel: requestedType === 'heladeria' ? 'Armá tu helado a medida' : '',
      allowIceCreamWizard: requestedType === 'heladeria',
      allowPerfumery: requestedType === 'perfumery',
      city: '',
      smartWeatherEnabled: false,
      ...buildStarterMenu(requestedType)
    });
  }

  // Welcome email for new Google Auth users (same template as register)
  if (isNewUser && restaurant) {
    const appUrl = process.env.APP_URL || `http://localhost:${process.env.PORT || 3000}`;
    emailService.sendWelcomeEmail({
      to: user.email,
      restaurantName: restaurant.name || restaurant.bizName,
      menuUrl: `${appUrl}/m/${restaurant.slug}`,
      studioUrl: `${appUrl}/studio`
    }).catch((err) => console.error('❌ [WelcomeEmail]', err.message));
    emailService.sendNewClientNotification({
      source: 'google',
      clientEmail: user.email,
      clientName: user.name,
      restaurantName: restaurant.name || restaurant.bizName,
      slug: restaurant.slug,
      menuUrl: `${appUrl}/m/${restaurant.slug}`
    }).catch((err) => console.error('[NewClientNotification]', err.message));
  }

  return { user, restaurant, isNewUser };
}

/**
 * Firmar/verificar el state CSRF del flujo redirect: payload `nonce.ts.tipo`
 * con HMAC-SHA256 de JWT_SECRET. El valor viaja en la URL (Google lo devuelve
 * tal cual) Y en cookie httpOnly; el callback exige igualdad en tiempo
 * constante — un state forjado sin cookie no completa sesión.
 */
function signGoogleState(parts) {
  const payload = parts.join('.');
  const mac = crypto.createHmac('sha256', JWT_SECRET).update(payload).digest('hex');
  return `${Buffer.from(payload).toString('base64url')}.${mac}`;
}

function verifyGoogleState(stateParam, cookieState) {
  if (!stateParam || !cookieState || !timingSafeEqualHex(String(stateParam), String(cookieState))) {
    return null;
  }
  try {
    const [payloadB64, mac] = String(stateParam).split('.');
    const payload = Buffer.from(payloadB64, 'base64url').toString();
    const expected = crypto.createHmac('sha256', JWT_SECRET).update(payload).digest('hex');
    if (!timingSafeEqualHex(mac, expected)) return null;
    const [nonce, ts, businessType] = payload.split('.');
    const age = Date.now() - Number(ts);
    if (!nonce || !Number.isFinite(age) || age < 0 || age > 10 * 60 * 1000) return null;
    return { nonce, businessType: ['restaurant', 'heladeria', 'perfumery', 'events'].includes(businessType) ? businessType : 'restaurant' };
  } catch {
    return null;
  }
}

// Mutex en proceso por jti de reset: serializa el check-then-set de
// isResetTokenValid/invalidateResetToken (dos POST concurrentes con el mismo
// enlace no pueden pasar ambos la verificación).
const resetLocks = new Map();
async function withResetLock(jti, fn) {
  const prev = resetLocks.get(jti) || Promise.resolve();
  let release;
  const current = new Promise((resolve) => { release = resolve; });
  resetLocks.set(jti, current);
  await prev.catch(() => {});
  try {
    return await fn();
  } finally {
    release();
    if (resetLocks.get(jti) === current) resetLocks.delete(jti);
  }
}

/**
 * Verifica email+password y devuelve el usuario fresco (migra legacy a
 * bcrypt en el camino, sin cambiar la clave). Lanza INVALID_CREDENTIALS.
 * Compartido por /login y /device para no duplicar la lógica.
 */
async function verifyUserCredentials(email, password) {
  // Lookup FRESCO (P0-2): la nube manda. Un tombstone de otra réplica no
  // puede loguear contra el espejo local; si la nube no responde y no hay
  // espejo, es 503 — nunca "credenciales incorrectas" por infraestructura.
  const lookup = await db.getUserByEmailFresh(email);
  if (!lookup.ok) {
    throw new AppError('No pudimos verificar tus credenciales en este momento. Reintentá en unos segundos.', 503, 'USER_LOOKUP_UNAVAILABLE');
  }
  const user = lookup.user;
  if (!user || typeof user.password !== 'string') {
    throw new AppError('Credenciales incorrectas', 401, 'INVALID_CREDENTIALS');
  }
  // Legacy sin hashear: comparación en tiempo constante y migración
  // transparente a bcrypt en el mismo login (la clave NO cambia).
  let isMatch;
  let legacyUpgraded = false;
  if (user.password.startsWith('$2')) {
    isMatch = await comparePassword(password, user.password);
  } else {
    const a = crypto.createHash('sha256').update(String(password)).digest();
    const b = crypto.createHash('sha256').update(String(user.password)).digest();
    isMatch = crypto.timingSafeEqual(a, b);
    if (isMatch) {
      await db.updateUserPassword(user.id, await hashPassword(password));
      legacyUpgraded = true;
    }
  }
  if (!isMatch) {
    throw new AppError('Credenciales incorrectas', 401, 'INVALID_CREDENTIALS');
  }
  if (legacyUpgraded) {
    const refreshed = db.findUserById(user.id);
    if (refreshed) return refreshed;
  }
  return user;
}

/**
 * Middleware to normalize email in request body before validation
 */
function normalizeEmailInput(req, res, next) {
  if (req.body && req.body.email) {
    req.body.email = String(req.body.email).trim().toLowerCase();
  }
  next();
}

/**
 * GET /api/auth/supabase-config
 * Exposes Supabase URL and anon key to the browser client for OAuth flows.
 * The anon key is intentionally public — it is protected by Row Level Security (RLS).
 */
router.get('/supabase-config', (req, res) => {
  res.setHeader('Cache-Control', 'public, max-age=300');
  res.json({
    supabaseUrl: process.env.SUPABASE_URL || '',
    supabaseAnonKey: process.env.SUPABASE_ANON_KEY || ''
  });
});

/**
 * GET /api/auth/google/config
 * Exposes Google OAuth Client ID for GIS initialization.
 */
router.get('/google/config', (req, res) => {
  res.setHeader('Cache-Control', 'public, max-age=300');
  res.json({
    clientId: process.env.GOOGLE_CLIENT_ID || ''
  });
});

/**
 * POST /api/auth/google
 * Validates Google ID token via verifyIdToken, checks email_verified,
 * creates or logs in the user, and returns a JWT session.
 */
router.post('/google', checkSubscriptionKillSwitch, async (req, res, next) => {
  try {
    const { credential, restaurantName, businessType } = req.body;

    if (!credential) {
      throw new AppError('No Google credential received.', 400, 'GOOGLE_CREDENTIAL_REQUIRED');
    }

    const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '';
    if (!GOOGLE_CLIENT_ID) {
      throw new AppError('Google sign-in is not configured on the server.', 503, 'GOOGLE_AUTH_NOT_CONFIGURED');
    }

    const client = new OAuth2Client(GOOGLE_CLIENT_ID);

    const ticket = await client.verifyIdToken({
      idToken: credential,
      audience: GOOGLE_CLIENT_ID
    });

    const googleProfile = ticket.getPayload();

    if (!googleProfile?.email) {
      throw new AppError('Could not retrieve email from Google profile.', 401, 'GOOGLE_EMAIL_MISSING');
    }

    if (googleProfile.email_verified !== true) {
      throw new AppError('Google account must have a verified email.', 401, 'GOOGLE_EMAIL_NOT_VERIFIED');
    }

    const requestedType = ['restaurant', 'heladeria', 'perfumery', 'events'].includes(businessType)
      ? businessType
      : 'restaurant';
    const requestedRestaurantName = String(restaurantName || '').trim().slice(0, 80);

    const { user, restaurant } = await upsertGoogleUser(googleProfile, requestedType, requestedRestaurantName);

    const token = mintSessionToken(user);
    res.cookie('auth_token', token, COOKIE_OPTIONS);

    const safeUser = publicUser(user);
    return successResponse(res, { user: safeUser, restaurant }, 'Acceso con Google exitoso. Sesión guardada en cookie segura.', 200, { flatData: true });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/auth/google/start?businessType=
 * Flujo redirect authorization-code para MOBILE (y cualquier navegador donde
 * FedCM/One Tap falla: WebViews Android, iOS Safari). Google bloquea el
 * OAuth embebido en WebViews, pero una navegación top-level al consentimiento
 * funciona en cualquier navegador real; sin popup = sin bloqueador.
 * Fail-closed: 503 sin GOOGLE_CLIENT_ID + GOOGLE_CLIENT_SECRET.
 * `?probe=1` devuelve JSON {ready, salesClosed} para que el frontend pregunte
 * sin navegar. El probe NUNCA navega ni crea sesión: informa configuración, así
 * que NO lo tapa el gate de ventas (antes devolvía 503 SALES_CLOSED y el menú
 * culpaba falsamente a GOOGLE_CLIENT_SECRET).
 */
router.get('/google/start', (req, res, next) => {
  try {
    const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '';
    const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET || '';
    const ready = Boolean(GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET);
    const salesClosed = Boolean(process.env.ALLOW_NEW_SUBSCRIPTIONS)
      && ['false', '0', 'no', 'off'].includes(String(process.env.ALLOW_NEW_SUBSCRIPTIONS).toLowerCase());

    if (req.query.probe === '1') {
      return successResponse(
        res,
        { ready, salesClosed, clientId: GOOGLE_CLIENT_ID || '' },
        'Google OAuth config',
        200,
        { flatData: true }
      );
    }

    if (salesClosed) {
      throw new AppError('New registrations are paused.', 503, 'SALES_CLOSED');
    }

    if (!ready) {
      return res.redirect('/?registro=1&google=noconfig');
    }

    const requestedType = ['restaurant', 'heladeria', 'perfumery', 'events'].includes(req.query.businessType)
      ? req.query.businessType
      : 'restaurant';
    const appUrl = process.env.APP_URL || `http://localhost:${process.env.PORT || 3000}`;
    const redirectUri = `${appUrl}/api/auth/google/callback`;
    const state = signGoogleState([
      crypto.randomBytes(12).toString('hex'),
      String(Date.now()),
      requestedType
    ]);

    // Cookie espejo del state (httpOnly): el callback compara en tiempo constante.
    res.cookie('g_state', state, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 10 * 60 * 1000
    });

    const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    authUrl.searchParams.set('response_type', 'code');
    authUrl.searchParams.set('client_id', GOOGLE_CLIENT_ID);
    authUrl.searchParams.set('redirect_uri', redirectUri);
    authUrl.searchParams.set('scope', 'openid email profile');
    authUrl.searchParams.set('state', state);
    authUrl.searchParams.set('prompt', 'select_account');

    return res.redirect(authUrl.toString());
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/auth/google/callback
 * Dos modos:
 *  1. Authorization-code (flujo redirect mobile): `code`+`state` en query →
 *     verifica el state contra la cookie espejo, intercambia el código por el
 *     id_token en el token endpoint de Google, reutiliza la MISMA lógica de
 *     alta (upsertGoogleUser) y redirige sesionado a /studio.html.
 *  2. Legacy fragment (GIS fallback histórico): sin `code`, sirve la página
 *     pasiva que extrae el id_token del fragment (google-auth-callback.js).
 */
router.get('/google/callback', async (req, res, next) => {
  try {
    const { code, state } = req.query;

    if (code && state) {
      const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '';
      const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET || '';
      // Mismo redirect_uri ABSOLUTO que /google/start (Google exige coincidencia
      // exacta al canjear el código). Sin esta definición el exchange lanzaba
      // ReferenceError y el flujo redirect moría con 500.
      const appUrl = process.env.APP_URL || `http://localhost:${process.env.PORT || 3000}`;
      // Redirects relativos (mismo origen): nunca abrimos la puerta a un
      // APP_URL desincronizado (anti open-redirect tras autenticar).
      const landing = '/?registro=1';

      if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET) {
        return res.redirect(`${landing}&google=noconfig`);
      }
      const stateData = verifyGoogleState(state, req.cookies?.g_state);
      res.clearCookie('g_state');
      if (!stateData) {
        return res.redirect(`${landing}&google=state`);
      }

      // Exchange del código: form-urlencoded al token endpoint (15s timeout).
      const tokenRes = await fetchWithTimeout('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code: String(code),
          client_id: GOOGLE_CLIENT_ID,
          client_secret: GOOGLE_CLIENT_SECRET,
          redirect_uri: `${appUrl}/api/auth/google/callback`,
          grant_type: 'authorization_code'
        }).toString()
      });
      if (!tokenRes.ok) {
        console.error('[GoogleOAuth] token exchange falló:', tokenRes.status);
        return res.redirect(`${landing}&google=exchange`);
      }
      const tokens = await tokenRes.json();
      if (!tokens.id_token) {
        return res.redirect(`${landing}&google=exchange`);
      }

      const client = new OAuth2Client(GOOGLE_CLIENT_ID);
      const ticket = await client.verifyIdToken({
        idToken: tokens.id_token,
        audience: GOOGLE_CLIENT_ID
      });
      const googleProfile = ticket.getPayload();
      if (!googleProfile?.email || googleProfile.email_verified !== true) {
        return res.redirect(`${landing}&google=email`);
      }

      const { user } = await upsertGoogleUser(googleProfile, stateData.businessType, '');
      const token = mintSessionToken(user);
      res.cookie('auth_token', token, COOKIE_OPTIONS);
      return res.redirect('/studio.html');
    }

    // Legacy: fragment flow (sin code) — página pasiva que completa por fetch.
    const html = `
<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Completando acceso con Google...</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0; background: #0E1412; color: #F7FAFC; }
    .container { text-align: center; padding: 2rem; }
    .spinner { width: 40px; height: 40px; border: 3px solid rgba(236,201,75,0.3); border-top: 3px solid #ECC94B; border-radius: 50%; animation: spin 1s linear infinite; margin: 0 auto 1.5rem; }
    @keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
    .msg { font-size: 1rem; color: #A0AEC0; }
  </style>
</head>
<body>
  <div class="container">
    <div class="spinner"></div>
    <div class="msg">Completando acceso con Google...</div>
  </div>
  <script src="/js/google-auth-callback.js"></script>
</body>
</html>
    `;
    
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(html);
  } catch (err) {
    next(err);
  }
});

router.post('/supabase-callback', checkSubscriptionKillSwitch, async (req, res, next) => {
  try {
    const accessToken = String(req.body?.accessToken || '');
    if (!accessToken || accessToken.length > 10000) {
      throw new AppError('No se recibió una sesión válida de Supabase.', 400, 'SUPABASE_ACCESS_TOKEN_REQUIRED');
    }

    const supabase = getSupabaseClient();
    if (!supabase) {
      throw new AppError('La autenticación de Supabase no está disponible.', 503, 'SUPABASE_AUTH_UNAVAILABLE');
    }

    const { data: authData, error: authError } = await supabase.auth.getUser(accessToken);
    const supabaseUser = authData?.user;
    if (authError || !supabaseUser?.id || !supabaseUser.email) {
      throw new AppError('La sesión de Supabase no es válida o expiró.', 401, 'INVALID_SUPABASE_SESSION');
    }

    const providers = supabaseUser.app_metadata?.providers || [];
    if (supabaseUser.app_metadata?.provider !== 'google' && !providers.includes('google')) {
      throw new AppError('La sesión recibida no corresponde a una cuenta Google.', 401, 'GOOGLE_PROVIDER_REQUIRED');
    }

    if (!supabaseUser.email_confirmed_at) {
      throw new AppError('La cuenta de Google debe tener un correo verificado.', 401, 'GOOGLE_EMAIL_NOT_VERIFIED');
    }

    const email = supabaseUser.email.trim().toLowerCase();
    const requestedType = ['restaurant', 'heladeria', 'perfumery', 'events'].includes(req.body?.businessType)
      ? req.body.businessType
      : 'restaurant';
    const requestedRestaurantName = String(req.body?.restaurantName || '').trim().slice(0, 80);
    const lookup = await db.getUserByEmailFresh(email);
    if (!lookup.ok) {
      throw new AppError('No pudimos verificar tu cuenta en este momento. Reintentá en unos segundos.', 503, 'USER_LOOKUP_UNAVAILABLE');
    }
    let user = lookup.user;
    let restaurant = user ? await loadRestaurantForSession(user.id) : null;

    if (!user) {
      const randomPassword = crypto.randomBytes(48).toString('hex');
      try {
        user = await db.createUser({
          id: supabaseUser.id,
          email,
          password: await hashPassword(randomPassword),
          name: String(supabaseUser.user_metadata?.full_name || supabaseUser.user_metadata?.name || 'Responsable').slice(0, 80),
          email_confirmed_at: new Date().toISOString()
        });
      } catch (e) {
        if (e && e.code === 'EMAIL_ALREADY_EXISTS') {
          const again = await db.getUserByEmailFresh(email);
          if (again.ok && again.user) user = again.user;
          else throw new AppError('El email ya está registrado', 409, 'EMAIL_ALREADY_EXISTS');
        } else if (e && e.code === 'USER_LOOKUP_UNAVAILABLE') {
          throw new AppError('No pudimos verificar tu email en este momento. Reintentá en unos segundos.', 503, 'USER_LOOKUP_UNAVAILABLE');
        } else {
          throw e;
        }
      }
    }

    if (user && !restaurant) {
      restaurant = await loadRestaurantForSession(user.id);
    }

    if (!restaurant) {
      const displayName = supabaseUser.user_metadata?.full_name || supabaseUser.user_metadata?.name;
      const restaurantName = requestedRestaurantName || String(displayName ? `Mi local (${displayName})` : 'Mi Restaurante').slice(0, 80);
      restaurant = await db.saveRestaurant(user.id, {
        name: restaurantName,
        bizName: restaurantName,
        businessType: requestedType,
        currency: '$',
        theme: defaultThemeForBusinessType(requestedType),
        iceCreamButtonStyle: defaultIceCreamButtonStyleFor(requestedType),
        iceCreamBuilderLabel: requestedType === 'heladeria' ? 'Armá tu helado a medida' : '',
        allowIceCreamWizard: requestedType === 'heladeria',
        allowPerfumery: requestedType === 'perfumery',
        city: '',
        smartWeatherEnabled: false,
        ...buildStarterMenu(requestedType)
      });
    }

    const token = mintSessionToken(user);
    res.cookie('auth_token', token, COOKIE_OPTIONS);
    const safeUser = publicUser(user);
    return successResponse(res, { user: safeUser, restaurant }, 'Google sign-in successful. Session stored in secure cookie.', 200, { flatData: true });
  } catch (err) {
    next(err);
  }
});

/**
 * Menú de ejemplo con el que arranca toda cuenta nueva (registro con correo o
 * con Google): el usuario ve un menú publicable de inmediato en lugar de un
 * Studio vacío, y sirve para probar el flujo completo sin cargar datos.
 * La heladería nace con carta de heladería (no con burgers): categorías y
 * sabores reales para que el armador artesanal funcione desde el minuto uno.
 */
function defaultThemeForBusinessType(businessType) {
  return businessType === 'heladeria' ? 'helado-fiesta' : 'emerald';
}
function defaultIceCreamButtonStyleFor(businessType) {
  return businessType === 'heladeria' ? 'fiesta' : 'clasico';
}
function buildStarterMenu(businessType) {
  if (businessType === 'heladeria') {
    return {
      categories: [
        { id: 'cat_choco', name: 'Chocolates' },
        { id: 'cat_ddl', name: 'Dulces de Leche' },
        { id: 'cat_cremas', name: 'Cremas Especiales' },
        { id: 'cat_frutales', name: 'Frutales al Agua' }
      ],
      dishes: [
        { id: 'd_h1', categoryId: 'cat_choco', name: 'Chocolate Amargo 70%', price: 320, description: 'Cacao puro intenso con notas tostadas', tags: ['star'] },
        { id: 'd_h2', categoryId: 'cat_ddl', name: 'Dulce de Leche Tradicional', price: 310, description: 'Receta rioplatense de cocción lenta', tags: ['star'] },
        { id: 'd_h3', categoryId: 'cat_cremas', name: 'Tramontana Clásica', price: 330, description: 'Crema americana con dulce de leche y crocante', tags: [] },
        { id: 'd_h4', categoryId: 'cat_frutales', name: 'Limón Silvestre al Agua', price: 290, description: 'Zumo natural recién exprimido, liviano', tags: ['vegan'] }
      ]
    };
  }
  return {
    categories: [
      { id: 'cat_hamburguesas', name: 'Burgers Artesanales' },
      { id: 'cat_milanesas', name: 'Milanesas de la Casa' },
      { id: 'cat_postres', name: 'Postres Rioplatenses' },
      { id: 'cat_bebidas', name: 'Bebidas & Cafetería' }
    ],
    dishes: [
      { id: 'd_1', categoryId: 'cat_hamburguesas', name: 'Burger Criolla de Entraña', price: 490, description: 'Pan brioche, provoleta fundida y chimichurri', tags: ['star'] },
      { id: 'd_2', categoryId: 'cat_milanesas', name: 'Milanesa Napolitana Clásica', price: 540, description: 'Lomo empanado, salsa casera, jamón y muzzarella', tags: [] },
      { id: 'd_3', categoryId: 'cat_postres', name: 'Flan Casero con Dulce de Leche', price: 260, description: 'Receta tradicional con crema batida', tags: ['star'] },
      { id: 'd_4', categoryId: 'cat_bebidas', name: 'Flat White Cremoso', price: 190, description: 'Café de especialidad con leche texturizada', tags: ['veggie'] }
    ]
  };
}

/**
 * POST /api/auth/register
 * Handles user registration with email normalization and Supabase Auth email confirmation
 */
router.post('/register', checkSubscriptionKillSwitch, normalizeEmailInput, registerLimiter, validateBody(registerSchema), async (req, res, next) => {
  try {
    const { email, password, name, restaurantName, bizName, businessType } = req.body;

    // Disposable domains check
    const disposableDomains = ['yopmail.com','tempmail.com','guerrillamail.com','10minutemail.com','throwaway.email','mailinator.com','trashmail.com','fakeinbox.com','sharklasers.com','guerrillamailblock.com','grr.la','dispostable.com','temp-mail.org','mohmal.com','maildrop.cc'];
    const emailDomain = email.split('@')[1]?.toLowerCase();
    if (disposableDomains.includes(emailDomain)) {
      throw new AppError('No se permiten correos temporales o desechables. Usá tu email profesional.', 400, 'DISPOSABLE_EMAIL_REJECTED');
    }

    // Lookup FRESCO (P0-2): el chequeo de duplicado mira la nube, no solo el
    // espejo de esta réplica. Si no se puede verificar, 503 honesto.
    const existingLookup = await db.getUserByEmailFresh(email);
    if (!existingLookup.ok) {
      throw new AppError('No pudimos verificar tu email en este momento. Reintentá en unos segundos.', 503, 'USER_LOOKUP_UNAVAILABLE');
    }
    const existing = existingLookup.user;
    if (existing) {
      // Anti-enumeración: la respuesta es idéntica haya o no cuenta (200
      // genérico), así un atacante no puede probar qué emails existen. Se
      // avisa al titular real por email y el frontend muestra la pantalla
      // "revisá tu correo" (requiresEmailVerification) en ambos casos.
      emailService.sendEmail({
        to: email,
        subject: 'Alguien intentó registrarse con tu email - ScanGo',
        text: 'Hola: detectamos un intento de registro con esta casilla, que ya tiene una cuenta. Si fuiste vos, iniciá sesión o recuperá tu contraseña. Si no fuiste vos, ignorá este mensaje.'
      }).catch(() => {});
      return successResponse(
        res,
        { registered: false, requiresEmailVerification: true },
        'Si el email es válido, te enviamos las instrucciones a tu casilla. Revisá tu correo.',
        200,
        { flatData: true }
      );
    }

    // Supabase Auth SignUp with email confirmation redirect URL
    const appUrl = process.env.APP_URL || `http://localhost:${process.env.PORT || 3000}`;
    const redirectUrl = `${appUrl}/email-verified.html`;
    let sbUser = null;

    const supabase = getSupabaseClient();
    if (supabase) {
      try {
        const { data: authData, error: authError } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: redirectUrl,
            data: { name, restaurantName: restaurantName || bizName, businessType }
          }
        });
        if (!authError && authData) {
          sbUser = authData.user;
        } else if (authError) {
          // Casos reales: dominio rechazado ("invalid email") o cuota de envíos
          // ("email rate limit exceeded"). Se degrada a cuenta local sin
          // verificación, pero tiene que quedar visible en los logs (sin PII).
          console.warn('[Supabase Auth SignUp Error]', authError.message);
        }
      } catch (err) {
        console.warn('[Supabase Auth SignUp Warning]', err.message);
      }
    }

    // Hash password locally
    const hashedPassword = await hashPassword(password);
    const userId = sbUser ? sbUser.id : undefined;

    let user;
    try {
      user = await db.createUser({
        ...(userId ? { id: userId } : {}),
        email,
        password: hashedPassword,
        name: name || 'Responsable',
        email_confirmed_at: sbUser ? (sbUser.email_confirmed_at || null) : new Date().toISOString()
      });
    } catch (e) {
      if (e && e.code === 'EMAIL_ALREADY_EXISTS') {
        // Carrera: otra alta ganó entre el chequeo y el insert. Misma
        // respuesta genérica anti-enumeración que el caso "ya existe".
        return successResponse(
          res,
          { registered: false, requiresEmailVerification: true },
          'Si el email es válido, te enviamos las instrucciones a tu casilla. Revisá tu correo.',
          200,
          { flatData: true }
        );
      }
      if (e && e.code === 'USER_LOOKUP_UNAVAILABLE') {
        throw new AppError('No pudimos verificar tu email en este momento. Reintentá en unos segundos.', 503, 'USER_LOOKUP_UNAVAILABLE');
      }
      throw e;
    }

    const finalBizName = restaurantName || bizName || 'Mi Restaurante';
    // F4 · Atribución viral: el `?ref=` de la landing se honra SOLO si apunta a
    // una carta REAL existente (nunca demo) — si no, el alta sigue sin origen
    // inventado. Se escribe acá, una única vez (stripPrivilegedFields la bloquea
    // después en /save).
    const refSlug = sanitizeRefSlug(req.body.ref);
    // `lazyLoadRestaurant` espera la hidratación cloud: en Vercel el local
    // referente puede no estar en el JSON local todavía al primer request.
    const referrer = refSlug ? await db.lazyLoadRestaurant(refSlug) : null;
    const acquiredVia = referrer && !isDemoSlug(referrer.slug) ? referrer.slug : '';
    const restaurantData = {
      name: finalBizName,
      bizName: finalBizName,
      slogan: businessType === 'heladeria' ? 'Heladería artesanal: sabores de la casa y armador a medida' : 'Especialidad, masas artesanales y cocina de autor',
      currency: '$',
      phone: '59899123456',
      theme: defaultThemeForBusinessType(businessType),
      businessType,
      allowPerfumery: businessType === 'perfumery',
      allowIceCreamWizard: businessType === 'heladeria',
      iceCreamBuilderLabel: businessType === 'heladeria' ? 'Armá tu helado a medida' : '',
      iceCreamButtonStyle: defaultIceCreamButtonStyleFor(businessType),
      wifi: { ssid: 'Restaurante_Clientes', password: 'pizarronrico' },
      ...buildStarterMenu(businessType)
    };

    // acquiredVia está en PRIVILEGED_FIELDS (bloqueado en /save), pero en el
    // alta es el único momento para escribirlo. El patrón de spread
    // condicional se mantiene visible; NO se pasa por stripPrivilegedFields
    // (que lo eliminaría). Se agrega directamente al payload de guardado
    // para que se persista en el JSON local y la nube.
    const acquisitionData = { ...(acquiredVia ? { acquiredVia } : {}) };
    const restaurantPayload = { ...stripPrivilegedFields(restaurantData), ...acquisitionData };
    const restaurant = await db.saveRestaurant(user.id, restaurantPayload);

    const token = mintSessionToken(user);
    res.cookie('auth_token', token, COOKIE_OPTIONS);

    // Send welcome email
    emailService.sendWelcomeEmail({
      to: user.email,
      restaurantName: restaurant.name || restaurant.bizName,
      menuUrl: `${appUrl}/m/${restaurant.slug}`,
      studioUrl: `${appUrl}/studio`
    }).catch((err) => {
      // Fire-and-forget: un fallo de email jamás debe tumbar el proceso
      console.error('❌ [WelcomeEmail]', err.message);
    });

    // Notify owner of new client (fire-and-forget)
    emailService.sendNewClientNotification({
      source: 'register',
      clientEmail: user.email,
      clientName: user.name,
      restaurantName: restaurant.name || restaurant.bizName,
      slug: restaurant.slug,
      menuUrl: `${appUrl}/m/${restaurant.slug}`
    }).catch((err) => {
      console.error('[NewClientNotification]', err.message);
    });

    const safeUser = publicUser(user);
    // Con Supabase activo, la casilla recién se confirma desde el link del correo:
    // el frontend usa este flag para mostrar la pantalla "revisá tu correo"
    // en vez de tirar al usuario a un Studio donde no puede guardar nada (403).
    const requiresEmailVerification = Boolean(sbUser && !sbUser.email_confirmed_at);
    return successResponse(
      res,
      { user: safeUser, restaurant, requiresEmailVerification },
      requiresEmailVerification
        ? 'Registro exitoso. Te enviamos un correo para confirmar tu casilla: abrí el enlace para empezar a editar tu menú.'
        : 'Registro exitoso. Tu cuenta está lista: ya podés editar y publicar tu menú.',
      200,
      { flatData: true }
    );
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/auth/login
 */
router.post('/login', loginLimiter, normalizeEmailInput, validateBody(loginSchema), async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const user = await verifyUserCredentials(email, password);

    // Espera la hidratación cloud: en un cold start el JSON local todavía no
    // tiene el restaurante y el login no debe devolver null (el Studio lo
    // interpretaría como cuenta sin local).
    const restaurant = await loadRestaurantForSession(user.id);
    const token = mintSessionToken(user);
    res.cookie('auth_token', token, COOKIE_OPTIONS);

    const safeUser = publicUser(user);
    return successResponse(res, { user: safeUser, restaurant }, 'Inicio de sesión exitoso. Sesión guardada en cookie segura.', 200, { flatData: true });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/auth/me
 */
router.get('/me', async (req, res, next) => {
  try {
    // authenticateRequest ya validó frescura (cloud/local) y dejó el usuario
    // fresco en req.authUser; el findUserById es solo un fallback.
    const decoded = await authenticateRequest(req);
    const user = req.authUser || db.findUserById(decoded.userId);
    if (!user) {
      throw new AppError('Usuario no encontrado', 404, 'USER_NOT_FOUND');
    }

    const restaurant = await loadRestaurantForSession(decoded.userId);

    const safeUser = publicUser(user);
    return successResponse(
      res,
      {
        user: safeUser,
        restaurant,
        // Solo un "no existe confirmado" habilita al frontend a crear el local.
        // Si la hidratación falla, esta ruta responde 503 y no llega acá.
        canCreateRestaurant: !restaurant
      },
      'Operación exitosa',
      200,
      { flatData: true }
    );
  } catch (err) {
    if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
      return next(new AppError('Token inválido o expirado', 401, 'INVALID_TOKEN'));
    }
    next(err);
  }
});

/**
 * GET /api/auth/session
 * Probe liviano de sesión para la landing: responde 200 SIEMPRE
 * ({ authenticated: bool }) para que el visitante anónimo no genere un
 * 401 ruidoso en su consola (antes la landing pegaba a /me y cada visita
 * sin sesión ensuciaba la consola de producción). Sin datos de usuario:
 * para eso está /me. Nunca cachear (el estado es por cookie).
 */
router.get('/session', async (req, res) => {
  let authenticated = false;
  try {
    await authenticateRequest(req);
    authenticated = true;
  } catch {
    authenticated = false;
  }
  res.setHeader('Cache-Control', 'private, no-store');
  return res.json({ success: true, authenticated });
});

/**
 * POST /api/auth/logout
 * Revoca el jti server-side (la sesión muere aunque conserven el token)
 * y borra la cookie con los mismos flags con que se seteó.
 */
router.post('/logout', (req, res) => {
  try {
    const raw = req.cookies?.auth_token
      || (req.headers.authorization && req.headers.authorization.split(' ')[1]);
    if (raw) {
      const decoded = jwt.verify(raw, JWT_SECRET, { algorithms: ['HS256'] });
      if (decoded && decoded.jti) revokeJti(decoded.jti, decoded.exp);
    }
  } catch { /* best-effort: el logout siempre responde 200 */ }
  res.clearCookie('auth_token', COOKIE_OPTIONS);
  return successResponse(res, null, 'Cierre de sesión exitoso');
});

/**
 * POST /api/auth/device
 * Emite una credencial opaca para la app nativa (Capacitor corre en otro
 * origen y las cookies SameSite=Lax no viajan). El crudo se devuelve UNA vez
 * (nunca se almacena: solo su hash). Re-login del mismo deviceName rota.
 * Rate-limit de auth aplicado (mismo que /login).
 */
router.post('/device', normalizeEmailInput, validateBody(deviceLoginSchema), async (req, res, next) => {
  try {
    const { email, password, deviceName } = req.body;
    const user = await verifyUserCredentials(email, password);
    // pwdTs del usuario al emitir: un reset posterior mata el token en todas
    // las réplicas (verifyDeviceToken + getUserSessionState en el middleware).
    const { raw, record } = issueDeviceToken(user.id, deviceName, {
      pwdTs: user.updatedAt || user.createdAt || null
    });
    return successResponse(res, { deviceToken: raw, device: record }, 'Dispositivo vinculado. Guardá el token: no se muestra de nuevo.', 201);
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/auth/devices — lista dispositivos vinculados (sin hashes).
 */
router.get('/devices', authMiddleware, async (req, res, next) => {
  try {
    return successResponse(res, { devices: listDeviceTokens(req.user.userId) }, 'Dispositivos vinculados');
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /api/auth/devices/:id — revoca un dispositivo.
 */
router.delete('/devices/:id', authMiddleware, async (req, res, next) => {
  try {
    const revoked = revokeDeviceToken(req.user.userId, req.params.id);
    if (!revoked) {
      throw new AppError('Dispositivo no encontrado', 404, 'DEVICE_NOT_FOUND');
    }
    return successResponse(res, null, 'Dispositivo desvinculado');
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/auth/forgot-password
 * Handles automated password recovery email with single-use JTI and strict 15m expiration.
 *
 * Security:
 * - Token generated with crypto.randomBytes(32) (min 32 bytes), stored hashed-adjacent in DB
 * - Token is single-use: invalidated immediately after password change or if a new one is requested
 * - Anti-enumeration: always returns 200 OK with generic message whether email exists or not
 * - Rate limiting / cooldown: if a non-expired token exists for the user created < 15 min ago,
 *   no new email is sent (prevents spam)
 * - If Resend send fails, token is invalidated (no orphaned tokens)
 * - URL uses process.env.APP_URL (never localhost hardcoded)
 */
router.post('/forgot-password', normalizeEmailInput, async (req, res, next) => {
  try {
    const { email } = req.body;
    if (!email) {
      throw new AppError('El email es requerido', 400, 'EMAIL_REQUIRED');
    }
    // Lookup FRESCO: el enlace no puede emitirse para una cuenta borrada en
    // otra réplica. Un fallo de verificación es 503 honesto (no 200 falso).
    const lookup = await db.getUserByEmailFresh(email);
    if (!lookup.ok) {
      throw new AppError('No pudimos verificar tu email en este momento. Reintentá en unos segundos.', 503, 'USER_LOOKUP_UNAVAILABLE');
    }
    const user = lookup.user;
    if (user) {
      // Cooldown: si ya hay un token no expirado creado hace < 15 min, no enviamos otro email
      const tokens = readJson(RESET_TOKENS_FILE, []);
      const recentToken = tokens.find(t =>
        t.userId === user.id &&
        !t.used &&
        t.expiresAt > Date.now() &&
        Date.now() - t.createdAt < 15 * 60 * 1000
      );
      if (recentToken) {
        // Ya hay un token reciente, no enviamos otro email (anti-spam)
        // Pero respondemos 200 genérico para anti-enumeración
        return successResponse(res, null, 'Si el correo está registrado en ScanGo, recibirás las instrucciones para restablecer tu contraseña en los próximos minutos.');
      }

      // Token JWT firmado (crypto.randomBytes(32) sería solo hex, no verificable con jwt.verify)
      const jti = crypto.randomUUID();
      const expiresInSeconds = 15 * 60; // 15 minutos estrictos
      const resetToken = jwt.sign(
        { userId: user.id, email: user.email, purpose: 'reset-password' },
        JWT_SECRET,
        { expiresIn: expiresInSeconds, jwtid: jti }
      );
      const expiresAt = Date.now() + expiresInSeconds * 1000;

      // Guardar el token ANTES de enviar el email para garantizar single-use
      await db.savePasswordResetToken(user.id, jti, expiresAt);

      const appUrl = process.env.APP_URL || `http://localhost:${process.env.PORT || 3000}`;
      const resetUrl = `${appUrl}/reset-password.html?token=${resetToken}`;
      let emailSent = false;
      try {
        await emailService.sendEmail({
          to: user.email,
          subject: 'Recuperación de contraseña - ScanGo',
          html: `<div style="font-family:sans-serif; max-width:600px; margin:0 auto; padding:20px; background:#111; color:#eee; border-radius:8px;">
            <h2 style="color:#d4af37;">Recuperación de Contraseña - ScanGo</h2>
            <p>Hola <strong>${user.name || 'Usuario'}</strong>,</p>
            <p>Recibimos una solicitud para restablecer la contraseña de tu cuenta de restaurante.</p>
            <p style="margin:24px 0;">
              <a href="${resetUrl}" style="background:#d4af37; color:#111; padding:12px 24px; text-decoration:none; font-weight:bold; border-radius:6px; display:inline-block;">Restablecer mi Contraseña</a>
            </p>
            <p style="font-size:12px; color:#888;">Este enlace es de un solo uso y es válido durante 15 minutos. Si no solicitaste este cambio, podés ignorar este mensaje o contactarnos directamente por WhatsApp.</p>
          </div>`
        });
        emailSent = true;
      } catch (mailErr) {
        console.warn('Advertencia al enviar email de recuperación:', mailErr.message);
        // Si el email falló, invalidar el token para que no quede huérfano
        await db.invalidateResetToken(jti);
      }
    }
    return successResponse(res, null, 'Si el correo está registrado en ScanGo, recibirás las instrucciones para restablecer tu contraseña en los próximos minutos.');
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/auth/verify-reset-token
 * Validates reset token and JTI single-use status before rendering UI
 */
router.get('/verify-reset-token', (req, res, next) => {
  try {
    const token = req.query.token;
    if (!token) {
      throw new AppError('Token de recuperación requerido', 400, 'TOKEN_REQUIRED');
    }

    let decoded;
    try {
      decoded = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] });
    } catch (jwtErr) {
      if (jwtErr.name === 'TokenExpiredError') {
        throw new AppError('El enlace de recuperación ha expirado (límite de 15 minutos). Por favor solicita uno nuevo.', 401, 'TOKEN_EXPIRED');
      }
      throw new AppError('Token de recuperación inválido o alterado', 401, 'INVALID_TOKEN');
    }

    if (decoded.purpose !== 'reset-password' || !decoded.jti) {
      throw new AppError('Token no válido para recuperación de contraseña', 400, 'INVALID_TOKEN_PURPOSE');
    }

    const isValid = db.isResetTokenValid(decoded.userId, decoded.jti);
    if (!isValid) {
      throw new AppError('Este enlace de recuperación ya ha sido utilizado o ha sido invalidado.', 400, 'TOKEN_ALREADY_USED');
    }

    return successResponse(res, { valid: true, email: decoded.email }, 'Token válido para restablecimiento');
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/auth/reset-password
 * Executes password update, verifying single-use JTI and revoking token immediately
 */
router.post('/reset-password', async (req, res, next) => {
  try {
    const { token, password, newPassword } = req.body;
    const finalPassword = password || newPassword;

    if (!token) {
      throw new AppError('Token de recuperación requerido', 400, 'TOKEN_REQUIRED');
    }
    if (!finalPassword || String(finalPassword).length < 6) {
      throw new AppError('La nueva contraseña debe tener al menos 6 caracteres', 400, 'PASSWORD_TOO_SHORT');
    }

    let decoded;
    try {
      decoded = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] });
    } catch (jwtErr) {
      if (jwtErr.name === 'TokenExpiredError') {
        throw new AppError('El enlace de recuperación ha expirado (límite de 15 minutos). Por favor solicita uno nuevo.', 401, 'TOKEN_EXPIRED');
      }
      throw new AppError('Token de recuperación inválido o alterado', 401, 'INVALID_TOKEN');
    }

    if (decoded.purpose !== 'reset-password' || !decoded.jti) {
      throw new AppError('Token no válido para restablecimiento de contraseña', 400, 'INVALID_TOKEN_PURPOSE');
    }

    // Claim atómico del enlace (mutex por jti): dos POST concurrentes con el
    // mismo token se serializan; el segundo ve el jti consumido → 400.
    // updateUserPassword pisa updatedAt → todas las sesiones previas mueren
    // por pwdTs en checkSessionFreshness (la robada no sobrevive al reset).
    return await withResetLock(decoded.jti, async () => {
      // Verify JTI has not been consumed yet
      const isValid = db.isResetTokenValid(decoded.userId, decoded.jti);
      if (!isValid) {
        throw new AppError('Este enlace de recuperación ya fue utilizado previamente o ha expirado.', 400, 'TOKEN_ALREADY_USED');
      }

      // Estado FRESCO: un reset de una cuenta borrada en otra réplica no
      // puede revivirla; si la nube no responde y no hay espejo, 503.
      const state = await db.getUserSessionState(decoded.userId);
      if (state.status === 'unavailable') {
        throw new AppError('No pudimos verificar tu cuenta en este momento. Reintentá en unos segundos.', 503, 'USER_LOOKUP_UNAVAILABLE');
      }
      if (state.status !== 'active' || !state.user) {
        throw new AppError('Usuario no encontrado', 404, 'USER_NOT_FOUND');
      }
      const user = state.user;

      // Immediately revoke/invalidate the JTI to prevent reuse
      await db.invalidateResetToken(decoded.jti);

      // Hash new password and update in database
      const hashedPassword = await hashPassword(finalPassword);
      await db.updateUserPassword(user.id, hashedPassword);
      // Un reset mata TODO: sesiones JWT (pwdTs) y dispositivos vinculados.
      revokeAllUserDevices(user.id);

      return successResponse(res, null, 'Contraseña restablecida exitosamente. Ya podés iniciar sesión.');
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/auth/set-password
 * Establece la primera contraseña para un usuario que se autentica por
 * Google (no tiene contraseña tradicional) o quiere crear su primera
 * clave. Requiere sesión válida (JWT cookie).
 * El cuerpo debe traer: { newPassword: string }
 */
router.post('/set-password', authMiddleware, async (req, res, next) => {
  try {
    const { newPassword } = req.body;

    if (!newPassword || String(newPassword).length < 6) {
      throw new AppError('La contraseña debe tener al menos 6 caracteres', 400, 'PASSWORD_TOO_SHORT');
    }

    const userId = req.authUser?.id;
    if (!userId) {
      throw new AppError('Usuario no encontrado', 404, 'USER_NOT_FOUND');
    }

    // Estado fresco: verificar que el usuario exista y esté activo
    const state = await db.getUserSessionState(userId);
    if (state.status === 'unavailable') {
      throw new AppError('No pudimos verificar tu cuenta en este momento. Reintentá en unos segundos.', 503, 'USER_LOOKUP_UNAVAILABLE');
    }
    if (state.status !== 'active' || !state.user) {
      throw new AppError('Usuario no encontrado', 404, 'USER_NOT_FOUND');
    }

    const user = state.user;

    // Hashear y guardar la nueva contraseña
    const hashedPassword = await hashPassword(newPassword);
    await db.updateUserPassword(user.id, hashedPassword);

    // Revocar todas las sesiones y dispositivos previos para forzar re-autenticación
    revokeAllUserDevices(user.id);

    return successResponse(res, null, 'Contraseña establecida exitosamente. Ya podés iniciar sesión con email y contraseña.');
  } catch (err) {
    next(err);
  }
});

module.exports = router;
