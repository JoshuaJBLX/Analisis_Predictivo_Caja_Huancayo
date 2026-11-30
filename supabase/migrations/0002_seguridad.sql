-- ============================================================================
-- 0002_seguridad.sql · RiesgoScore Huancayo · RLS y permisos
--
-- Modelo de acceso (plan 4.1 y 3):
--   · El servidor Next.js hace TODAS las escrituras con la clave secreta
--     (rol service_role, que no está sujeto a RLS) y solo después de verificar
--     el rol del usuario en cada ruta (lib/api.ts → autorizar).
--   · Con la clave pública + la sesión del usuario (rol authenticated) solo se
--     puede LEER, y RLS limita qué filas:
--       cliente  → solo lo suyo;
--       analista → toda la cartera (sin destino_latente);
--       admin    → todo (sin destino_latente; ese dato solo lo lee el servidor).
--   · anon (sin sesión) no tiene ningún permiso.
-- ============================================================================

create schema if not exists private;
grant usage on schema private to authenticated;

create or replace function private.rol_actual()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select p.rol from public.perfiles p where p.user_id = (select auth.uid())::text;
$$;

create or replace function private.cliente_id_actual()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select p.cliente_id from public.perfiles p where p.user_id = (select auth.uid())::text;
$$;

create or replace function private.es_personal()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select private.rol_actual()) in ('analista', 'admin'), false);
$$;

revoke all on function private.rol_actual()        from public, anon, authenticated;
revoke all on function private.cliente_id_actual() from public, anon, authenticated;
revoke all on function private.es_personal()       from public, anon, authenticated;
grant execute on function private.rol_actual()        to authenticated;
grant execute on function private.cliente_id_actual() to authenticated;
grant execute on function private.es_personal()       to authenticated;

-- ---------------------------------------------------------------------------
-- RLS activado en TODAS las tablas
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array[
    'corridas_generador', 'productos', 'clientes', 'perfiles', 'billeteras',
    'solicitudes', 'prestamos', 'cuotas', 'movimientos', 'recordatorios',
    'notificaciones', 'opiniones_ia', 'estado_sistema', 'modelos', 'bitacora', 'kpi_diario'
  ]::text[]
  loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Políticas de lectura (no hay políticas de escritura: authenticated no escribe)
-- ---------------------------------------------------------------------------
create policy perfiles_lectura on public.perfiles for select to authenticated
  using (user_id = (select auth.uid())::text or (select private.es_personal()));

create policy productos_lectura on public.productos for select to authenticated
  using (true);

create policy clientes_lectura on public.clientes for select to authenticated
  using (id = (select private.cliente_id_actual()) or (select private.es_personal()));

create policy billeteras_lectura on public.billeteras for select to authenticated
  using (cliente_id = (select private.cliente_id_actual()) or (select private.es_personal()));

create policy movimientos_lectura on public.movimientos for select to authenticated
  using ((select private.es_personal()) or exists (
    select 1 from public.billeteras b
    where b.id = movimientos.billetera_id and b.cliente_id = (select private.cliente_id_actual())));

create policy solicitudes_lectura on public.solicitudes for select to authenticated
  using (cliente_id = (select private.cliente_id_actual()) or (select private.es_personal()));

create policy prestamos_lectura on public.prestamos for select to authenticated
  using (cliente_id = (select private.cliente_id_actual()) or (select private.es_personal()));

create policy cuotas_lectura on public.cuotas for select to authenticated
  using ((select private.es_personal()) or exists (
    select 1 from public.prestamos p
    where p.id = cuotas.prestamo_id and p.cliente_id = (select private.cliente_id_actual())));

create policy recordatorios_lectura on public.recordatorios for select to authenticated
  using ((select private.es_personal()) or exists (
    select 1 from public.cuotas c join public.prestamos p on p.id = c.prestamo_id
    where c.id = recordatorios.cuota_id and p.cliente_id = (select private.cliente_id_actual())));

create policy notificaciones_lectura on public.notificaciones for select to authenticated
  using (usuario_id = (select auth.uid())::text or (select private.rol_actual()) = 'admin');

create policy opiniones_lectura on public.opiniones_ia for select to authenticated
  using ((select private.es_personal()));

create policy corridas_lectura on public.corridas_generador for select to authenticated
  using ((select private.es_personal()));

create policy modelos_lectura on public.modelos for select to authenticated
  using ((select private.es_personal()));

create policy estado_lectura on public.estado_sistema for select to authenticated
  using ((select private.es_personal()));

create policy kpi_lectura on public.kpi_diario for select to authenticated
  using ((select private.es_personal()));

create policy bitacora_lectura on public.bitacora for select to authenticated
  using ((select private.rol_actual()) = 'admin');

-- ---------------------------------------------------------------------------
-- Permisos (GRANT). Se revoca lo que Supabase da por defecto y se otorga lo mínimo.
-- ---------------------------------------------------------------------------
revoke all on all tables in schema public from anon, authenticated;

grant select on
  public.corridas_generador, public.productos, public.clientes, public.perfiles,
  public.billeteras, public.solicitudes, public.cuotas, public.movimientos,
  public.recordatorios, public.notificaciones, public.opiniones_ia,
  public.estado_sistema, public.modelos, public.bitacora, public.kpi_diario
  to authenticated;

-- PRÉSTAMOS: permiso por columna, SIN destino_latente.
grant select (
  id, cliente_id, solicitud_id, producto_id, monto, tea, plazo_meses, frecuencia,
  n_cuotas, fecha_desembolso, estado, banda, segmento, created_at, orden_fila
) on public.prestamos to authenticated;

grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

-- ============================================================================
-- Fin de 0002_seguridad.sql
-- ============================================================================
