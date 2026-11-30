-- ============================================================================
-- MIGRACIÓN 014 — ÍNDICES DE RENDIMIENTO PARA PURGES Y CONSULTAS CALIENTES
--
-- Agrega índices adicionales (nunca destrutivos) para acelerar los crons de
-- retención y consultas frecuentes en tablas operacionales. Idempotente: se
-- puede ejecutar varias veces con CREATE INDEX IF NOT EXISTS.
--
-- Aplicar en el SQL Editor de Supabase. Si no se aplica, el backend degrada
-- honestamente (consultas más lentas en purge mensual; nada se rompe).
-- ============================================================================

-- push_subscriptions: filtros frecuentes en listSubscriptions (restaurant + role simulado)
-- Nota: `role` no es columna (se resuelve en cache local); no hay índice que agregar acá.

-- notification_events: purge mensual filtra por is_read + created_at (finding P1).
-- Sin este índice es full scan sobre una tabla que acumula eventos (mozo, pedido,
-- reserva, reseña, night_summary, birthday_nudge).
CREATE INDEX IF NOT EXISTS idx_notification_events_is_read_created
  ON public.notification_events (is_read, created_at DESC);

-- audit_logs: purge global de retención filtra por created_at.
CREATE INDEX IF NOT EXISTS idx_audit_logs_created
  ON public.audit_logs (created_at DESC);

-- telemetry_events: purge global de retención filtra por created_at.
CREATE INDEX IF NOT EXISTS idx_telemetry_events_created
  ON public.telemetry_events (created_at DESC);

-- ============================================================================
-- FIN MIGRACIÓN 014
-- ============================================================================
