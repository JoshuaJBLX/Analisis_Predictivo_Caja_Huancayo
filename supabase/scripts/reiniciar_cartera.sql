-- ============================================================================
-- reiniciar_cartera.sql · RiesgoScore Huancayo
-- ⚠️  BORRA DE FORMA DEFINITIVA toda la cartera simulada (no se puede deshacer).
--
-- Úsalo solo para volver a generar la cartera desde cero (por ejemplo, antes de
-- la sustentación o tras un cambio del generador). Se ejecuta a mano en
-- Supabase → SQL Editor. Todo va en UNA transacción: o se aplica completo o nada.
--
-- BORRA: clientes, billeteras, movimientos, solicitudes, préstamos, cuotas,
--        recordatorios, notificaciones, opiniones de IA, corridas, KPI diarios,
--        bitácora y los usuarios de prueba `auditoria.a1.*` de la auditoría.
-- CONSERVA: las 3 cuentas demo (perfiles + Supabase Auth), productos y modelos.
--
-- Después: generar la cartera nueva desde la app (Admin → Generar cartera) o con
--   $env:RS_GENERAR_SUPABASE = "1"; npx vitest run tests/auditoria/generar_cartera_supabase.test.ts
-- ============================================================================

begin;

delete from public.movimientos;
delete from public.recordatorios;
delete from public.cuotas;
delete from public.prestamos;
delete from public.solicitudes;
delete from public.opiniones_ia;
delete from public.notificaciones;
delete from public.billeteras;
delete from public.perfiles where email like 'auditoria.a1.%';
delete from auth.users where email like 'auditoria.a1.%';
update public.perfiles set cliente_id = null where cliente_id is not null;
delete from public.clientes;
delete from public.corridas_generador;
delete from public.kpi_diario;
delete from public.bitacora;
update public.estado_sistema
   set ultima_fecha_procesada = date '2025-01-01', version_kpi = null, lock = false, lock_adquirido_en = null;
-- Avisa a las copias del servidor que deben releer la base.
update public.control_concurrencia set version = version + 1, dueno = null, bloqueado_hasta = null;

commit;

-- Comprobación: debe dar clientes 0, cuotas 0, movimientos 0 y las 3 cuentas demo.
select (select count(*) from public.clientes)    as clientes,
       (select count(*) from public.cuotas)      as cuotas,
       (select count(*) from public.movimientos) as movimientos,
       (select string_agg(email || ' (' || rol || ')', ', ' order by email) from public.perfiles) as cuentas_demo,
       (select count(*) from public.productos)   as productos;
