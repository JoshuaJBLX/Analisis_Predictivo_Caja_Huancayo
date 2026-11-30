-- ============================================================================
-- 0004_version_kpi.sql · RiesgoScore Huancayo
-- Auditoría A1 (hallazgo H-21): se corrigió la fórmula de la mora simulada.
-- `version_kpi` guarda con qué definición se calculó kpi_diario; si no coincide
-- con la del código (VERSION_KPI en lib/generador/kpis.ts), la puesta al día
-- recalcula todo el histórico automáticamente.
-- ============================================================================

alter table public.estado_sistema add column if not exists version_kpi text;
