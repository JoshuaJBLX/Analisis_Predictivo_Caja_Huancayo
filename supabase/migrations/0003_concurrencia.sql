-- ============================================================================
-- 0003_concurrencia.sql · RiesgoScore Huancayo · bloqueo entre instancias
--
-- Auditoría A1 (hallazgo H-04). En Vercel pueden correr varias copias del
-- servidor a la vez. Para que dos visitas simultáneas no dupliquen pagos ni se
-- pisen los saldos, TODA escritura del servidor:
--   1. toma este bloqueo (rs_tomar_bloqueo); si otro lo tiene, espera;
--   2. relee la base si la `version` cambió desde su última lectura;
--   3. guarda sus cambios;
--   4. suelta el bloqueo y sube la `version` (rs_liberar_bloqueo), para que
--      las demás copias sepan que deben releer.
-- El bloqueo vence solo (bloqueado_hasta) si un proceso se cae a la mitad.
-- ============================================================================

create table public.control_concurrencia (
  id               text primary key check (id = 'unico'),
  version          bigint not null default 0,
  dueno            text,
  bloqueado_hasta  timestamptz
);

insert into public.control_concurrencia (id) values ('unico') on conflict (id) do nothing;

alter table public.control_concurrencia enable row level security;
revoke all on public.control_concurrencia from anon, authenticated;
grant all on public.control_concurrencia to service_role;

-- Devuelve la versión actual si se obtuvo el bloqueo; NULL si otro proceso lo tiene.
create or replace function public.rs_tomar_bloqueo(p_dueno text, p_segundos integer)
returns bigint
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v bigint;
begin
  update public.control_concurrencia
     set dueno = p_dueno,
         bloqueado_hasta = now() + make_interval(secs => p_segundos)
   where id = 'unico'
     and (dueno is null or bloqueado_hasta is null or bloqueado_hasta < now() or dueno = p_dueno)
  returning version into v;
  return v;
end;
$$;

-- Suelta el bloqueo; si hubo cambios sube la versión. Devuelve la versión final.
create or replace function public.rs_liberar_bloqueo(p_dueno text, p_hubo_cambios boolean)
returns bigint
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v bigint;
begin
  update public.control_concurrencia
     set dueno = null,
         bloqueado_hasta = null,
         version = version + case when p_hubo_cambios then 1 else 0 end
   where id = 'unico' and dueno = p_dueno
  returning version into v;
  if v is null then
    -- El bloqueo venció y otro proceso lo tomó: igual se avisa que hubo cambios.
    if p_hubo_cambios then
      update public.control_concurrencia set version = version + 1 where id = 'unico'
      returning version into v;
    else
      select version into v from public.control_concurrencia where id = 'unico';
    end if;
  end if;
  return v;
end;
$$;

revoke all on function public.rs_tomar_bloqueo(text, integer)   from public, anon, authenticated;
revoke all on function public.rs_liberar_bloqueo(text, boolean) from public, anon, authenticated;
grant execute on function public.rs_tomar_bloqueo(text, integer)   to service_role;
grant execute on function public.rs_liberar_bloqueo(text, boolean) to service_role;

-- ============================================================================
-- Fin de 0003_concurrencia.sql
-- ============================================================================
