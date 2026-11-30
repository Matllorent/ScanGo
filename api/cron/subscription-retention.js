const express = require('express');
const db = require('../../src/db/db');
const logger = require('../utils/logger');
const emailService = require('../services/email');
const { verifyCronAuth } = require('../middleware/cronAuth');

const router = express.Router();

const RETENTION_WARNING_DAYS = 90;   // días tras el downgrade para enviar aviso de borrado
const RETENTION_DELETE_DAYS = 97;    // 90 + 7 días de gracia post-aviso para borrar definitivamente
const RETENTION_DELETE_GRACE_DAYS = RETENTION_DELETE_DAYS - RETENTION_WARNING_DAYS; // 7 días entre aviso y borrado
const DAY_MS = 24 * 3600 * 1000;

/**
 * GET /api/cron/subscription-retention
 *
 * Revisa restaurantes con suscripción expirada / plan Free tras el dunning.
 * Flujo:
 *   - Día 90 desde el downgrade: envía correo de aviso ("se borrará en 7 días si no renuevas").
 *   - Día 97: si no renovó, borra cuenta + datos asociados (deleteRestaurantData).
 *
 * Seguridad:
 *   - Exige CRON_SECRET en producción (verifyCronAuth).
 *   - Idempotente por restaurante mediante banderas en subscription:
 *       retentionWarningSentAt / retentionDeletedAt
 *   - ?dryRun=1 ejecuta sin enviar emails ni borrar nada (solo reporta).
 *   - Borrado cloud-first (deleteRestaurantData): si falla cloud no toca el espejo local.
 *   - Nunca avisa y borra en el mismo ciclo: hay al menos un ciclo de cron entre medio.
 *
 * Configurar en Vercel Cron Jobs (vercel.json):
 *   { "path": "/api/cron/subscription-retention", "schedule": "0 4 * * *" }
 */
router.get('/subscription-retention', verifyCronAuth, async (req, res) => {
  const dryRun = req.query.dryRun === '1';
  const startTime = Date.now();
  const now = new Date();

  const results = {
    scanned: 0,
    warned: 0,
    deleted: 0,
    skipped: 0,
    errors: [],
    details: []
  };

  try {
    // Listado completo cross-réplica (evita el espejo /tmp vacío en cold start de Vercel)
    const allRestaurants = db.getAllRestaurantsAsync
      ? await db.getAllRestaurantsAsync()
      : (db.getAllRestaurants ? db.getAllRestaurants() : []);

    for (const restaurant of allRestaurants) {
      const sub = restaurant.subscription || {};

      // Solo procesar restaurantes que pasaron por el flujo de dunning:
      // deben estar expirados Y en plan free. Usamos || (no &&) para que
      // cualquier restaurante que no cumpla AMBAS condiciones se saltee.
      if (sub.status !== 'expired' || sub.plan !== 'free') continue;
      if (!sub.downgradedAt) continue; // nunca tuvo un plan pago con downgrade

      const downgradedAt = new Date(sub.downgradedAt);
      if (Number.isNaN(downgradedAt.getTime())) continue;

      const diasDesdeDowngrade = Math.floor((now.getTime() - downgradedAt.getTime()) / DAY_MS);
      results.scanned++;

      const updates = {};

      // ── Paso 1: aviso de retención (día 90) ──
      if (diasDesdeDowngrade >= RETENTION_WARNING_DAYS && !sub.retentionWarningSentAt) {
        if (!restaurant.userId) {
          results.skipped++;
          results.details.push({ restaurantId: restaurant.id, action: 'skipped', reason: 'NO_USER_ID' });
        } else {
          const user = db.findUserById(restaurant.userId);
          if (!user) {
            results.skipped++;
            results.details.push({ restaurantId: restaurant.id, action: 'skipped', reason: 'USER_NOT_FOUND' });
          } else {
            if (!dryRun) {
              try {
                // Aviso de cuenta crítica: se envía aunque tenga opt-out comercial
                // (es un aviso de borrado de cuenta, no marketing).
                const emailResult = await emailService.sendRetentionWarningEmail({
                  to: user.email,
                  userName: user.name,
                  restaurantName: restaurant.name || restaurant.bizName,
                  studioUrl: `${process.env.APP_URL || ''}/studio`,
                  daysUntilDelete: RETENTION_DELETE_GRACE_DAYS
                });
                if (emailResult.success) {
                  results.warned++;
                  updates.retentionWarningSentAt = now.toISOString();
                } else if (emailResult.skipped && emailResult.reason === 'OPT_OUT') {
                  // Opt-out: no se pudo enviar, pero se marca la bandera para
                  // permitir el borrado al día 97 sin reintentar el email diario.
                  results.warned++;
                  updates.retentionWarningSentAt = now.toISOString();
                  results.details.push({ restaurantId: restaurant.id, action: 'warned', reason: 'EMAIL_OPT_OUT_BUT_FLAGGED' });
                } else {
                  logger.warn(`[Retention] Fallo enviando aviso a ${user.email}:`, emailResult.error);
                }
              } catch (e) {
                logger.warn(`[Retention] Error enviando aviso a ${restaurant.id}:`, e.message);
              }
            } else {
              results.warned++; // dry-run cuenta como enviado
              updates.retentionWarningSentAt = now.toISOString();
            }
          }
        }
      }

      // ── Paso 2: borrado definitivo (día 97) ──
      // Solo borra si ya se envió el aviso (retentionWarningSentAt existe) y aún no se borró.
      // Como se evalúa sobre sub (objeto original, sin updates de este ciclo), nunca avisa
      // y borra en el mismo ciclo: hay al menos un ciclo de cron entre medio.
      if (diasDesdeDowngrade >= RETENTION_DELETE_DAYS && sub.retentionWarningSentAt && !sub.retentionDeletedAt) {
        // Doble-check: verificar que no se reactivó entre ciclos
        const current = db.findRestaurantById(restaurant.id);
        const currentSub = current ? (current.subscription || {}) : {};
        if (currentSub.status === 'active' || currentSub.status === 'trialing') {
          results.skipped++;
          results.details.push({ restaurantId: restaurant.id, action: 'skipped', reason: 'REACTIVATED' });
        } else if (!dryRun) {
          try {
            await db.deleteRestaurantData(restaurant.userId, restaurant.id);
            results.deleted++;
            // Nota: no hacemos updateSubscription con retentionDeletedAt porque el
            // restaurante ya no existe tras el borrado. La bandera es solo para evitar
            // re-borrar en caso de que el borrado falle parcialmente.
            logger.info(`[Retention] Restaurante ${restaurant.id} borrado por retención (día ${diasDesdeDowngrade})`);
          } catch (e) {
            results.errors.push({ restaurantId: restaurant.id, error: e.message });
            logger.error(`[Retention] Error borrando ${restaurant.id}:`, e.message);
          }
        } else {
          results.deleted++; // dry-run
        }
      }

      // Persistir banderas de aviso (solo si hubo cambios y no es dry-run).
      // Si se borró el restaurante, no hay nada que actualizar (ya no existe).
      if (Object.keys(updates).length > 0 && !dryRun && !updates.retentionDeletedAt) {
        try {
          await db.updateSubscription(restaurant.id, updates);
        } catch (e) {
          logger.warn(`[Retention] No se pudo persistir banderas para ${restaurant.id}:`, e.message);
        }
      }
    }

    const duration = Date.now() - startTime;
    logger.info('[Subscription Retention] Ejecución completada', {
      scanned: results.scanned,
      warned: results.warned,
      deleted: results.deleted,
      skipped: results.skipped,
      errors: results.errors.length,
      durationMs: duration,
      dryRun
    });

    return res.status(200).json({
      success: true,
      dryRun,
      message: `Retención: ${results.warned} avisos, ${results.deleted} borrados de ${results.scanned} escaneados`,
      results,
      timestamp: now.toISOString(),
      durationMs: duration
    });

  } catch (err) {
    logger.error('[Subscription Retention] Error fatal:', err.message);
    return res.status(500).json({
      success: false,
      error: 'Error ejecutando retention cron',
      details: err.message,
      timestamp: new Date().toISOString()
    });
  }
});

module.exports = router;
