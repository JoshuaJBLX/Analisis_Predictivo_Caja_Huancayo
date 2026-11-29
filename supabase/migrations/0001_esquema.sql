-- ============================================================================
-- 0001_esquema.sql · RiesgoScore Huancayo · OLTP (Supabase Postgres)
-- Prototipo académico · Universidad Continental · No es un canal oficial de
-- Caja Huancayo · Datos de clientes simulados.
--
-- IMPORTANTE: este archivo es SOLO CÓDIGO LOCAL. El proyecto Supabase está
-- pausado; no se ha aplicado ninguna migración a un proyecto remoto.
--
-- Convenciones (skill supabase-postgres-best-practices):
--   · identificadores snake_case en minúsculas;
--   · timestamptz para fechas/horas, date para días civiles (America/Lima);
--   · numeric para dinero (nunca float), bigint IDENTITY para PK técnicas;
--   · código visible único en cada entidad de negocio;
--   · created_at en TODAS las tablas y updated_at con trigger;
--   · FK con ON DELETE explícito y FK siempre indexada;
--   · RLS con helper SECURITY DEFINER en esquema privado (sin recursión).
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Enums
-- ---------------------------------------------------------------------------
create type public.rol              as enum ('cliente', 'analista', 'admin');
create type public.estado_solicitud as enum ('pendiente', 'aprobada', 'rechazada', 'observada');
create type public.estado_prestamo  as enum ('vigente', 'cancelado', 'en_mora', 'castigado');
create type public.estado_cuota     as enum ('pendiente', 'pagada', 'pagada_tarde', 'vencida', 'parcial');
create type public.tipo_movimiento  as enum ('ingreso', 'egreso', 'recarga', 'pago_cuota', 'desembolso');
create type public.proveedor_ia     as enum ('openrouter', 'gemini');

-- ---------------------------------------------------------------------------
-- 2. Trigger genérico de updated_at
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Catálogos de bandas y segmentos (grano = fila; ver 0002_semilla.sql)
--    No confundir con las dimensiones OLAP exportadas luego a Power BI.
-- ---------------------------------------------------------------------------
create table public.bandas_riesgo (
  id          bigint generated always as identity primary key,
  codigo      text not null unique check (codigo in ('Bajo', 'Medio', 'Alto')),
  orden       smallint not null check (orden between 1 and 3),
  regla       text not null,
  accion      text not null,
  fuente      text not null,
  es_supuesto boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.segmentos_cartera (
  id          bigint generated always as identity primary key,
  codigo      text not null unique check (codigo in ('S1', 'S2', 'S3')),
  nombre      text not null,
  orden       smallint not null check (orden between 1 and 3),
  descripcion text not null,
  estrategia  text not null,
  fuente      text not null,
  es_supuesto boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 4. Corridas del generador (va antes que clientes: clientes.corrida_id -> aquí)
-- ---------------------------------------------------------------------------
create table public.corridas_generador (
  id            bigint generated always as identity primary key,
  codigo        text not null unique check (codigo ~ '^COR-[0-9]{6}$'),
  admin_user_id uuid references auth.users(id) on delete set null,
  n_clientes    integer not null check (n_clientes between 50 and 300),
  semilla       bigint not null,
  fecha_inicio  timestamptz not null default now(),
  fecha_fin     timestamptz,
  duracion_ms   integer check (duracion_ms >= 0),
  conteos       jsonb not null default '{}'::jsonb,
  estado        text not null default 'en_curso'
                check (estado in ('en_curso', 'completada', 'fallida')),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint corridas_fechas_coherentes
    check (fecha_fin is null or fecha_fin >= fecha_inicio),
  constraint corridas_completada_con_fin
    check (estado <> 'completada' or fecha_fin is not null)
);

-- ---------------------------------------------------------------------------
-- 5. Catálogo de productos (valores en 0002_semilla.sql; TODOS supuestos salvo
--    el ticket de referencia derivado de la Memoria Anual 2025)
-- ---------------------------------------------------------------------------
create table public.productos (
  id                       bigint generated always as identity primary key,
  codigo                   text not null unique check (codigo in ('PME', 'MIC', 'CON', 'HIP')),
  nombre                   text not null,
  tipo_sbs                 text not null,
  frecuencias_permitidas   text[] not null
    check (cardinality(frecuencias_permitidas) > 0
           and frecuencias_permitidas <@ array['Mensual', 'Quincenal', 'Semanal', 'Diaria']::text[]),
  plazo_min_meses          integer not null check (plazo_min_meses > 0),
  plazo_max_meses          integer not null check (plazo_max_meses >= plazo_min_meses),
  monto_min_soles          numeric(14,2) not null check (monto_min_soles > 0),
  monto_max_soles          numeric(14,2) not null check (monto_max_soles >= monto_min_soles),
  tea_min_pct              numeric(7,3) not null check (tea_min_pct > 0),
  tea_max_pct              numeric(7,3) not null check (tea_max_pct >= tea_min_pct),
  monto_referencia_soles   numeric(14,2) not null check (monto_referencia_soles > 0),
  fuente_monto_referencia  text not null,
  fuente                   text not null,
  es_supuesto              boolean not null default true,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 6. Clientes: 15 atributos UCI como texto (sección 5.3 del plan)
-- ---------------------------------------------------------------------------
create table public.clientes (
  id                    bigint generated always as identity primary key,
  codigo                text not null unique check (codigo ~ '^CLI-[0-9]{6}$'),
  nombres               text not null,
  apellidos             text not null,
  dni_mask              text not null check (dni_mask ~ '^\*{4}[0-9]{4}$'),
  fecha_nacimiento      date not null check (fecha_nacimiento >= date '1930-01-01'),
  edad                  smallint not null check (edad between 18 and 100),
  region                text not null,                    -- supuesto documentado
  fecha_registro        date not null default (now() at time zone 'America/Lima')::date,
  origen                text not null default 'registrado'
                        check (origen in ('generado', 'registrado')),
  corrida_id            bigint references public.corridas_generador(id) on delete set null,

  -- 15 atributos categóricos UCI. Se guardan como texto literal de la categoría
  -- del DICCIONARIO del C2. No se fuerzan todas las etiquetas aquí porque el
  -- artifacts/perfiles_uci.json puede traer variantes de agrupación; la app sí
  -- debe usar las opciones de la sección 5.3.
  estado_cuenta         text not null,
  historial_crediticio  text not null,
  proposito             text not null,
  ahorro                text not null,
  antiguedad_empleo     text not null,
  cuota_sobre_ingreso   text not null,
  otros_deudores        text not null,
  anios_residencia      text not null,
  patrimonio            text not null,
  otros_planes_pago     text not null,
  vivienda              text not null,
  n_creditos_banco      text not null,
  tipo_empleo           text not null,
  dependientes          text not null,
  telefono              text not null check (telefono in ('Sí', 'No')),

  ingreso_mensual_soles numeric(14,2) not null check (ingreso_mensual_soles > 0),
  egreso_mensual_soles  numeric(14,2) not null
                        check (egreso_mensual_soles >= 0 and egreso_mensual_soles <= ingreso_mensual_soles),
  segmento              text not null references public.segmentos_cartera(codigo)
                        on update cascade on delete restrict,
  perfil_uci_ref        integer check (perfil_uci_ref between 1 and 1000),
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  constraint clientes_generado_tiene_corrida
    check (origen <> 'generado' or corrida_id is not null),
  constraint clientes_registrado_sin_ref_uci
    check (origen <> 'registrado' or perfil_uci_ref is null)
);

comment on column public.clientes.perfil_uci_ref is
  'Índice 1..1000 de ml/artifacts/perfiles_uci.json (remuestreo). No es FK: el artefacto vive fuera de Postgres.';

-- ---------------------------------------------------------------------------
-- 7. Perfiles de Auth (1 por usuario). El trigger de auth.users los crea como
--    cliente; rol y cliente_id se ajustan después desde el servidor.
-- ---------------------------------------------------------------------------
create table public.perfiles (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null unique references auth.users(id) on delete cascade,
  rol           public.rol not null default 'cliente',
  cliente_id    bigint unique references public.clientes(id) on delete set null,
  nombre_visible text not null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create or replace function public.handle_nuevo_usuario()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.perfiles (user_id, rol, nombre_visible)
  values (
    new.id,
    'cliente'::public.rol,
    coalesce(nullif(new.raw_user_meta_data ->> 'nombre_visible', ''),
             nullif(new.email, ''),
             'Cliente')
  )
  on conflict (user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_nuevo_usuario();

revoke all on function public.handle_nuevo_usuario() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 8. Billeteras
-- ---------------------------------------------------------------------------
create table public.billeteras (
  id              bigint generated always as identity primary key,
  cliente_id      bigint not null unique references public.clientes(id) on delete cascade,
  saldo           numeric(14,2) not null default 0 check (saldo >= 0),
  moneda          text not null default 'PEN' check (moneda = 'PEN'),
  actualizado_al  timestamptz not null default now(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 9. Modelos (antes de estado_sistema: hay FK a modelos.version)
-- ---------------------------------------------------------------------------
create table public.modelos (
  id            bigint generated always as identity primary key,
  version       text not null unique,
  tipo          text not null check (tipo in ('oficial_uci', 'reentrenado_simulado')),
  fecha         date not null,
  metricas      jsonb not null default '{}'::jsonb,
  coeficientes  jsonb not null default '{}'::jsonb,
  notas         text,
  activo        boolean not null default false,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create unique index modelos_activo_unico on public.modelos (activo) where activo;

-- ---------------------------------------------------------------------------
-- 10. Solicitudes
-- ---------------------------------------------------------------------------
create table public.solicitudes (
  id                     bigint generated always as identity primary key,
  codigo                 text not null unique check (codigo ~ '^SOL-[0-9]{8}$'),
  cliente_id             bigint not null references public.clientes(id) on delete cascade,
  producto_id            bigint not null references public.productos(id) on delete restrict,
  monto_soles            numeric(14,2) not null check (monto_soles > 0),
  plazo_meses            integer not null check (plazo_meses > 0),
  frecuencia             text not null
                         check (frecuencia in ('Mensual', 'Quincenal', 'Semanal', 'Diaria')),
  cuota_estimada_soles   numeric(14,2) not null check (cuota_estimada_soles > 0),
  prob_riesgo_bruta      numeric(7,6) not null
                         check (prob_riesgo_bruta between 0 and 1),
  prob_calibrada         numeric(7,6) not null
                         check (prob_calibrada between 0 and 1),
  banda                  text not null references public.bandas_riesgo(codigo)
                         on update cascade on delete restrict,
  segmento               text not null references public.segmentos_cartera(codigo)
                         on update cascade on delete restrict,
  factores               jsonb not null default '{}'::jsonb,
  estado                 public.estado_solicitud not null default 'pendiente',
  analista_user_id       uuid references auth.users(id) on delete set null,
  motivo                 text,
  fecha_solicitud        timestamptz not null default now(),
  fecha_decision         timestamptz,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  constraint solicitudes_decision_coherente
    check (fecha_decision is null or fecha_decision >= fecha_solicitud),
  constraint solicitudes_estado_decision
    check ((estado in ('pendiente', 'observada') and fecha_decision is null)
           or (estado in ('aprobada', 'rechazada') and fecha_decision is not null)),
  constraint solicitudes_motivo_requerido
    check (estado not in ('observada', 'rechazada') or motivo is not null)
);

-- ---------------------------------------------------------------------------
-- 11. Préstamos. destino_latente NUNCA se expone a cliente/analista: ver
--     sección de GRANTS y permisos de columna al final de este archivo.
-- ---------------------------------------------------------------------------
create table public.prestamos (
  id                 bigint generated always as identity primary key,
  codigo             text not null unique check (codigo ~ '^PRE-[0-9]{8}$'),
  cliente_id         bigint not null references public.clientes(id) on delete cascade,
  solicitud_id       bigint references public.solicitudes(id) on delete set null,
  producto_id        bigint not null references public.productos(id) on delete restrict,
  monto_soles        numeric(14,2) not null check (monto_soles > 0),
  tea_pct            numeric(7,3) not null check (tea_pct > 0),
  plazo_meses        integer not null check (plazo_meses > 0),
  frecuencia         text not null
                     check (frecuencia in ('Mensual', 'Quincenal', 'Semanal', 'Diaria')),
  n_cuotas           integer not null check (n_cuotas > 0),
  fecha_desembolso   date not null check (fecha_desembolso >= date '2025-01-01'),
  score_al_otorgar   numeric(7,6) not null check (score_al_otorgar between 0 and 1),
  banda              text not null references public.bandas_riesgo(codigo)
                     on update cascade on delete restrict,
  segmento           text not null references public.segmentos_cartera(codigo)
                     on update cascade on delete restrict,
  destino_latente    text check (destino_latente in ('pagador', 'moroso')),
  estado             public.estado_prestamo not null default 'vigente',
  fecha_cancelacion  date,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  constraint prestamos_cancelacion_coherente
    check (fecha_cancelacion is null or fecha_cancelacion >= fecha_desembolso),
  constraint prestamos_cancelado_con_fecha
    check (estado <> 'cancelado' or fecha_cancelacion is not null)
);

comment on column public.prestamos.destino_latente is
  'SECRETO DE SIMULACIÓN. Solo servidor (service_role). No legible por cliente ni analista; no lo usa la IA ni la alerta de cuotas.';

-- ---------------------------------------------------------------------------
-- 12. Cuotas
-- ---------------------------------------------------------------------------
create table public.cuotas (
  id               bigint generated always as identity primary key,
  prestamo_id      bigint not null references public.prestamos(id) on delete cascade,
  numero           integer not null check (numero > 0),
  fecha_vencimiento date not null check (fecha_vencimiento >= date '2025-01-01'),
  capital          numeric(14,2) not null check (capital > 0),
  interes          numeric(14,2) not null default 0 check (interes >= 0),
  monto            numeric(14,2) not null check (monto > 0),
  estado           public.estado_cuota not null default 'pendiente',
  fecha_pago       date,
  monto_pagado     numeric(14,2) not null default 0
                   check (monto_pagado >= 0 and monto_pagado <= monto),
  dias_atraso      integer not null default 0 check (dias_atraso >= 0),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint cuotas_numero_unico unique (prestamo_id, numero),
  constraint cuotas_pago_coherente
    check (fecha_pago is null or fecha_pago >= date '2025-01-01'),
  constraint cuotas_estado_pago
    check (estado in ('pagada', 'pagada_tarde') = (fecha_pago is not null)),
  constraint cuotas_pagada_completa
    check (estado <> 'pagada' or monto_pagado = monto),
  constraint cuotas_parcial
    check (estado <> 'parcial' or (monto_pagado > 0 and monto_pagado < monto)),
  constraint cuotas_sin_pago
    check (estado not in ('pendiente', 'vencida') or monto_pagado = 0)
);

-- ---------------------------------------------------------------------------
-- 13. Movimientos de billetera (depende de cuotas)
-- ---------------------------------------------------------------------------
create table public.movimientos (
  id               bigint generated always as identity primary key,
  billetera_id     bigint not null references public.billeteras(id) on delete cascade,
  fecha            timestamptz not null default now(),
  tipo             public.tipo_movimiento not null,
  monto            numeric(14,2) not null check (monto > 0),
  medio            text not null
                   check (medio in ('cajero_simulado', 'transferencia_simulada', 'automático')),
  saldo_resultante numeric(14,2) not null check (saldo_resultante >= 0),
  cuota_id         bigint references public.cuotas(id) on delete set null,
  descripcion      text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint movimientos_pago_tiene_cuota
    check (tipo <> 'pago_cuota' or cuota_id is not null)
);

-- ---------------------------------------------------------------------------
-- 14. Recordatorios. cliente_id está desnormalizado para RLS simple; el
--     servidor debe validar que coincida con cuota -> préstamo -> cliente.
-- ---------------------------------------------------------------------------
create table public.recordatorios (
  id               bigint generated always as identity primary key,
  cuota_id         bigint not null references public.cuotas(id) on delete cascade,
  cliente_id       bigint not null references public.clientes(id) on delete cascade,
  analista_user_id uuid references auth.users(id) on delete set null,
  fecha            timestamptz not null default now(),
  canal            text not null default 'app' check (canal = 'app'),
  mensaje          text not null,
  leido            boolean not null default false,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

comment on column public.recordatorios.cliente_id is
  'Desnormalizado solo para RLS. El servidor valida cuota.prestamo_id.cliente_id = cliente_id.';

-- ---------------------------------------------------------------------------
-- 15. Notificaciones
-- ---------------------------------------------------------------------------
create table public.notificaciones (
  id         bigint generated always as identity primary key,
  usuario_id uuid not null references auth.users(id) on delete cascade,
  tipo       text not null
             check (tipo in ('recordatorio', 'solicitud', 'prestamo', 'pago', 'general')),
  texto      text not null,
  leido      boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 16. Opiniones IA (caché por cliente O solicitud, proveedor y día)
-- ---------------------------------------------------------------------------
create table public.opiniones_ia (
  id              bigint generated always as identity primary key,
  cliente_id      bigint references public.clientes(id) on delete cascade,
  solicitud_id    bigint references public.solicitudes(id) on delete cascade,
  proveedor       public.proveedor_ia not null,
  modelo          text not null,
  veredicto       text not null check (veredicto in ('paga', 'no_paga')),
  prob            numeric(7,6) not null check (prob between 0 and 1),
  confianza       text not null check (confianza in ('baja', 'media', 'alta')),
  factores        jsonb not null default '[]'::jsonb,
  explicacion     text not null,
  coincide_con_ml boolean,
  latencia_ms     integer check (latencia_ms >= 0),
  error           text,
  dia             date not null default (now() at time zone 'America/Lima')::date,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint opiniones_objetivo_unico
    check ((cliente_id is null) <> (solicitud_id is null))
);

create unique index opiniones_ia_cliente_proveedor_dia_uidx
  on public.opiniones_ia (cliente_id, proveedor, dia)
  where cliente_id is not null;
create unique index opiniones_ia_solicitud_proveedor_dia_uidx
  on public.opiniones_ia (solicitud_id, proveedor, dia)
  where solicitud_id is not null;

-- ---------------------------------------------------------------------------
-- 17. Estado del sistema: FILA ÚNICA. Bloqueo cooperativo de la puesta al día.
-- ---------------------------------------------------------------------------
create table public.estado_sistema (
  id                    bigint primary key default 1 check (id = 1),
  ultima_fecha_procesada date not null default date '2024-12-31',
  lock                  boolean not null default false,
  lock_adquirido_en     timestamptz,
  lock_adquirido_por    text,
  version_modelo_activo text references public.modelos(version) on delete set null,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  constraint estado_lock_con_timestamp
    check (not lock or (lock_adquirido_en is not null and lock_adquirido_por is not null))
);

comment on table public.estado_sistema is
  'Fila única (id = 1). El servidor debe usar además pg_try_advisory_xact_lock(hashtext(''poner_al_dia'')) para evitar dos puestas al día simultáneas.';

-- ---------------------------------------------------------------------------
-- 18. Bitácora y KPI diario
-- ---------------------------------------------------------------------------
create table public.bitacora (
  id         bigint generated always as identity primary key,
  usuario_id uuid references auth.users(id) on delete set null,
  accion     text not null,
  entidad    text not null,
  detalle    jsonb not null default '{}'::jsonb,
  fecha      timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.kpi_diario (
  id                        bigint generated always as identity primary key,
  fecha                     date not null unique check (fecha >= date '2025-01-01'),
  mora_simulada_pct         numeric(6,3) check (mora_simulada_pct between 0 and 100),
  cuotas_exigibles          integer not null default 0 check (cuotas_exigibles >= 0),
  cuotas_vencidas           integer not null default 0 check (cuotas_vencidas >= 0),
  cuotas_pagadas_a_tiempo   integer not null default 0 check (cuotas_pagadas_a_tiempo >= 0),
  cuotas_en_riesgo          integer not null default 0 check (cuotas_en_riesgo >= 0),
  recordatorios_enviados    integer not null default 0 check (recordatorios_enviados >= 0),
  pagos_tras_recordatorio   integer not null default 0 check ( pagos_tras_recordatorio >= 0),
  conversion_aprobacion_pct numeric(6,3) check (conversion_aprobacion_pct between 0 and 100),
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 19. Índices (FK + búsquedas por fecha_vencimiento / estado / cliente / préstamo)
-- ---------------------------------------------------------------------------
create index clientes_corrida_id_idx        on public.clientes (corrida_id);
create index clientes_segmento_idx          on public.clientes (segmento);
create index clientes_fecha_registro_idx    on public.clientes (fecha_registro);

create index perfiles_rol_idx               on public.perfiles (rol);

create index billeteras_actualizado_al_idx  on public.billeteras (actualizado_al);

create index movimientos_billetera_id_idx   on public.movimientos (billetera_id);
create index movimientos_fecha_idx          on public.movimientos (fecha);
create index movimientos_tipo_idx           on public.movimientos (tipo);
create index movimientos_cuota_id_idx       on public.movimientos (cuota_id);
create index movimientos_billetera_fecha_idx on public.movimientos (billetera_id, fecha desc);

create index solicitudes_cliente_id_idx     on public.solicitudes (cliente_id);
create index solicitudes_producto_id_idx    on public.solicitudes (producto_id);
create index solicitudes_estado_idx         on public.solicitudes (estado);
create index solicitudes_banda_idx          on public.solicitudes (banda);
create index solicitudes_analista_user_idx  on public.solicitudes (analista_user_id);
create index solicitudes_fecha_solicitud_idx on public.solicitudes (fecha_solicitud);

create index prestamos_cliente_id_idx       on public.prestamos (cliente_id);
create index prestamos_estado_idx           on public.prestamos (estado);
create index prestamos_solicitud_id_idx     on public.prestamos (solicitud_id);
create index prestamos_producto_id_idx      on public.prestamos (producto_id);
create index prestamos_fecha_desembolso_idx on public.prestamos (fecha_desembolso);
create index prestamos_banda_idx            on public.prestamos (banda);

create index cuotas_fecha_vencimiento_idx   on public.cuotas (fecha_vencimiento);
create index cuotas_estado_idx              on public.cuotas (estado);
create index cuotas_prestamo_estado_idx     on public.cuotas (prestamo_id, estado);
create index cuotas_estado_vencimiento_idx  on public.cuotas (estado, fecha_vencimiento)
  where estado in ('pendiente', 'vencida', 'parcial');

create index recordatorios_cliente_id_idx   on public.recordatorios (cliente_id);
create index recordatorios_cuota_id_idx     on public.recordatorios (cuota_id);
create index recordatorios_analista_user_idx on public.recordatorios (analista_user_id);
create index recordatorios_fecha_idx        on public.recordatorios (fecha);

create index notificaciones_usuario_id_idx  on public.notificaciones (usuario_id);
create index notificaciones_no_leidas_idx   on public.notificaciones (usuario_id, created_at desc)
  where not leido;

create index opiniones_ia_proveedor_dia_idx on public.opiniones_ia (proveedor, dia);

create index corridas_admin_user_idx       on public.corridas_generador (admin_user_id);
create index corridas_fecha_inicio_idx     on public.corridas_generador (fecha_inicio);
create index corridas_estado_idx           on public.corridas_generador (estado);

create index modelos_tipo_idx              on public.modelos (tipo);
create index modelos_fecha_idx             on public.modelos (fecha);

create index bitacora_usuario_id_idx       on public.bitacora (usuario_id);
create index bitacora_fecha_idx            on public.bitacora (fecha);
create index bitacora_entidad_idx          on public.bitacora (entidad);

-- ---------------------------------------------------------------------------
-- 20. Trigger updated_at en todas las tablas que lo tienen
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array[
    'bandas_riesgo', 'segmentos_cartera', 'corridas_generador', 'productos',
    'clientes', 'perfiles', 'billeteras', 'modelos', 'solicitudes',
    'prestamos', 'cuotas', 'movimientos', 'recordatorios', 'notificaciones',
    'opiniones_ia', 'estado_sistema', 'bitacora', 'kpi_diario'
  ]::text[]
  loop
    execute format('drop trigger if exists %I on public.%I',
                   'trg_' || t || '_updated_at', t);
    execute format(
      'create trigger %I before update on public.%I for each row execute function public.set_updated_at()',
      'trg_' || t || '_updated_at', t
    );
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 21. Helpers RLS SECURITY DEFINER (esquema privado, search_path vacío)
--     Evitan recursión: leen public.perfiles con los privilegios del dueño de
--     la migración (postgres), que bypassea RLS. NO se les da EXECUTE a anon ni
--     a service_role; solo a authenticated, que es quien evaluará las policies.
-- ---------------------------------------------------------------------------
create schema if not exists private;

create or replace function private.rol_actual()
returns public.rol
language sql
stable
security definer
set search_path = ''
as $$
  select p.rol
  from public.perfiles p
  where p.user_id = (select auth.uid());
$$;

create or replace function private.cliente_id_actual()
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select p.cliente_id
  from public.perfiles p
  where p.user_id = (select auth.uid());
$$;

create or replace function private.billetera_id_actual()
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select b.id
  from public.billeteras b
  where b.cliente_id = (select private.cliente_id_actual());
$$;

revoke all on function private.rol_actual()          from public, anon, authenticated, service_role;
revoke all on function private.cliente_id_actual()   from public, anon, authenticated, service_role;
revoke all on function private.billetera_id_actual() from public, anon, authenticated, service_role;
grant execute on function private.rol_actual()          to authenticated;
grant execute on function private.cliente_id_actual()   to authenticated;
grant execute on function private.billetera_id_actual() to authenticated;

-- ---------------------------------------------------------------------------
-- 22. Habilitar RLS en TODAS las tablas de negocio
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array[
    'bandas_riesgo', 'segmentos_cartera', 'corridas_generador', 'productos',
    'clientes', 'perfiles', 'billeteras', 'modelos', 'solicitudes',
    'prestamos', 'cuotas', 'movimientos', 'recordatorios', 'notificaciones',
    'opiniones_ia', 'estado_sistema', 'bitacora', 'kpi_diario'
  ]::text[]
  loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 23. Policies
--     Cliente  -> solo lo suyo
--     Analista -> toda la cartera + decisiones y recordatorios
--     Admin    -> todo
--     Las policies usan (select private.rol_actual()) para que se evalúe una
--     sola vez por consulta (recomendación de performance de Supabase).
-- ---------------------------------------------------------------------------

-- Catálogos: lectura pública para cualquier usuario autenticado; escritura admin.
create policy catalogos_lectura on public.bandas_riesgo    for select to authenticated using (true);
create policy catalogos_lectura on public.segmentos_cartera for select to authenticated using (true);
create policy catalogos_lectura on public.productos         for select to authenticated using (true);

create policy bandas_admin_all    on public.bandas_riesgo     for all to authenticated
  using ((select private.rol_actual()) = 'admin'::public.rol)
  with check ((select private.rol_actual()) = 'admin'::public.rol);
create policy segmentos_admin_all on public.segmentos_cartera for all to authenticated
  using ((select private.rol_actual()) = 'admin'::public.rol)
  with check ((select private.rol_actual()) = 'admin'::public.rol);
create policy productos_admin_all on public.productos         for all to authenticated
  using ((select private.rol_actual()) = 'admin'::public.rol)
  with check ((select private.rol_actual()) = 'admin'::public.rol);

-- Perfiles
create policy perfiles_cliente_select on public.perfiles for select to authenticated
  using (user_id = (select auth.uid()));
create policy perfiles_cliente_insert on public.perfiles for insert to authenticated
  with check (user_id = (select auth.uid()) and rol = 'cliente'::public.rol);
create policy perfiles_cliente_update on public.perfiles for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and rol = 'cliente'::public.rol);
create policy perfiles_analista_select on public.perfiles for select to authenticated
  using ((select private.rol_actual()) = 'analista'::public.rol);
create policy perfiles_admin_all on public.perfiles for all to authenticated
  using ((select private.rol_actual()) = 'admin'::public.rol)
  with check ((select private.rol_actual()) = 'admin'::public.rol);

-- Clientes
create policy clientes_cliente_select on public.clientes for select to authenticated
  using (id = (select private.cliente_id_actual()));
create policy clientes_analista_select on public.clientes for select to authenticated
  using ((select private.rol_actual()) = 'analista'::public.rol);
create policy clientes_admin_all on public.clientes for all to authenticated
  using ((select private.rol_actual()) = 'admin'::public.rol)
  with check ((select private.rol_actual()) = 'admin'::public.rol);

-- Billeteras
create policy billeteras_cliente_select on public.billeteras for select to authenticated
  using (cliente_id = (select private.cliente_id_actual()));
create policy billeteras_analista_select on public.billeteras for select to authenticated
  using ((select private.rol_actual()) = 'analista'::public.rol);
create policy billeteras_admin_all on public.billeteras for all to authenticated
  using ((select private.rol_actual()) = 'admin'::public.rol)
  with check ((select private.rol_actual()) = 'admin'::public.rol);

-- Movimientos
create policy movimientos_cliente_select on public.movimientos for select to authenticated
  using (billetera_id = (select private.billetera_id_actual()));
create policy movimientos_analista_select on public.movimientos for select to authenticated
  using ((select private.rol_actual()) = 'analista'::public.rol);
create policy movimientos_admin_all on public.movimientos for all to authenticated
  using ((select private.rol_actual()) = 'admin'::public.rol)
  with check ((select private.rol_actual()) = 'admin'::public.rol);

-- Solicitudes: el cliente puede crear las suyas; el analista decide.
create policy solicitudes_cliente_select on public.solicitudes for select to authenticated
  using (cliente_id = (select private.cliente_id_actual()));
create policy solicitudes_cliente_insert on public.solicitudes for insert to authenticated
  with check (cliente_id = (select private.cliente_id_actual()));
create policy solicitudes_analista_select on public.solicitudes for select to authenticated
  using ((select private.rol_actual()) = 'analista'::public.rol);
create policy solicitudes_analista_update on public.solicitudes for update to authenticated
  using ((select private.rol_actual()) = 'analista'::public.rol)
  with check ((select private.rol_actual()) = 'analista'::public.rol);
create policy solicitudes_admin_all on public.solicitudes for all to authenticated
  using ((select private.rol_actual()) = 'admin'::public.rol)
  with check ((select private.rol_actual()) = 'admin'::public.rol);

-- Préstamos: el analista VE la cartera pero no puede escribir sobre destino_latente
-- (además, la columna no tiene GRANT para authenticated).
create policy prestamos_cliente_select on public.prestamos for select to authenticated
  using (cliente_id = (select private.cliente_id_actual()));
create policy prestamos_analista_select on public.prestamos for select to authenticated
  using ((select private.rol_actual()) = 'analista'::public.rol);
create policy prestamos_admin_all on public.prestamos for all to authenticated
  using ((select private.rol_actual()) = 'admin'::public.rol)
  with check ((select private.rol_actual()) = 'admin'::public.rol);

-- Cuotas
create policy cuotas_cliente_select on public.cuotas for select to authenticated
  using (exists (
    select 1 from public.prestamos p
    where p.id = cuotas.prestamo_id
      and p.cliente_id = (select private.cliente_id_actual())
  ));
create policy cuotas_analista_select on public.cuotas for select to authenticated
  using ((select private.rol_actual()) = 'analista'::public.rol);
create policy cuotas_admin_all on public.cuotas for all to authenticated
  using ((select private.rol_actual()) = 'admin'::public.rol)
  with check ((select private.rol_actual()) = 'admin'::public.rol);

-- Recordatorios: el analista crea y marca leídos; el cliente los ve y puede marcarlos.
create policy recordatorios_cliente_select on public.recordatorios for select to authenticated
  using (cliente_id = (select private.cliente_id_actual()));
create policy recordatorios_cliente_update on public.recordatorios for update to authenticated
  using (cliente_id = (select private.cliente_id_actual()))
  with check (cliente_id = (select private.cliente_id_actual()));
create policy recordatorios_analista_all on public.recordatorios for all to authenticated
  using ((select private.rol_actual()) = 'analista'::public.rol)
  with check ((select private.rol_actual()) = 'analista'::public.rol
              and analista_user_id = (select auth.uid()));
create policy recordatorios_admin_all on public.recordatorios for all to authenticated
  using ((select private.rol_actual()) = 'admin'::public.rol)
  with check ((select private.rol_actual()) = 'admin'::public.rol);

-- Notificaciones: estrictamente por usuario de Auth.
create policy notificaciones_usuario_select on public.notificaciones for select to authenticated
  using (usuario_id = (select auth.uid()));
create policy notificaciones_usuario_update on public.notificaciones for update to authenticated
  using (usuario_id = (select auth.uid()))
  with check (usuario_id = (select auth.uid()));
create policy notificaciones_admin_all on public.notificaciones for all to authenticated
  using ((select private.rol_actual()) = 'admin'::public.rol)
  with check ((select private.rol_actual()) = 'admin'::public.rol);

-- Opiniones IA
create policy opiniones_cliente_select on public.opiniones_ia for select to authenticated
  using (cliente_id = (select private.cliente_id_actual()));
create policy opiniones_analista_select on public.opiniones_ia for select to authenticated
  using ((select private.rol_actual()) = 'analista'::public.rol);
create policy opiniones_admin_all on public.opiniones_ia for all to authenticated
  using ((select private.rol_actual()) = 'admin'::public.rol)
  with check ((select private.rol_actual()) = 'admin'::public.rol);

-- Corridas, modelos, bitácora, estado y KPI
create policy corridas_analista_select on public.corridas_generador for select to authenticated
  using ((select private.rol_actual()) = 'analista'::public.rol);
create policy corridas_admin_all on public.corridas_generador for all to authenticated
  using ((select private.rol_actual()) = 'admin'::public.rol)
  with check ((select private.rol_actual()) = 'admin'::public.rol);

create policy modelos_analista_select on public.modelos for select to authenticated
  using ((select private.rol_actual()) = 'analista'::public.rol);
create policy modelos_admin_all on public.modelos for all to authenticated
  using ((select private.rol_actual()) = 'admin'::public.rol)
  with check ((select private.rol_actual()) = 'admin'::public.rol);

create policy estado_analista_select on public.estado_sistema for select to authenticated
  using ((select private.rol_actual()) = 'analista'::public.rol);
create policy estado_admin_all on public.estado_sistema for all to authenticated
  using ((select private.rol_actual()) = 'admin'::public.rol)
  with check ((select private.rol_actual()) = 'admin'::public.rol);

create policy kpi_analista_select on public.kpi_diario for select to authenticated
  using ((select private.rol_actual()) = 'analista'::public.rol);
create policy kpi_admin_all on public.kpi_diario for all to authenticated
  using ((select private.rol_actual()) = 'admin'::public.rol)
  with check ((select private.rol_actual()) = 'admin'::public.rol);

create policy bitacora_admin_all on public.bitacora for all to authenticated
  using ((select private.rol_actual()) = 'admin'::public.rol)
  with check ((select private.rol_actual()) = 'admin'::public.rol);

-- ---------------------------------------------------------------------------
-- 24. GRANTS mínimos
--     Supabase da privilegios amplios por defecto a anon/authenticated; aquí
--     se revocan y se vuelven a dar solo lo necesario. service_role (solo
--     servidor) conserva TODO, incluida la lectura de destino_latente.
-- ---------------------------------------------------------------------------
revoke all on schema public from public;
grant usage on schema public to anon, authenticated, service_role;

revoke all on all tables in schema public from public, anon, authenticated, service_role;

grant select on public.bandas_riesgo, public.segmentos_cartera, public.productos
  to authenticated;

grant select on
  public.perfiles, public.clientes, public.billeteras, public.movimientos,
  public.solicitudes, public.cuotas, public.recordatorios, public.notificaciones,
  public.opiniones_ia, public.corridas_generador, public.modelos,
  public.estado_sistema, public.kpi_diario, public.bitacora
  to authenticated;

grant insert on public.perfiles, public.solicitudes to authenticated;
grant update on public.perfiles, public.solicitudes, public.recordatorios,
               public.notificaciones to authenticated;

-- PRÉSTAMOS: GRANT DE COLUMNA. No se otorga SELECT a nivel de tabla, por lo que
-- destino_latente queda inaccesible para authenticated/anon aunque haya policy.
-- `select *` desde el cliente/analista fallará: usar lista explícita de columnas.
grant select (
  id, codigo, cliente_id, solicitud_id, producto_id, monto_soles, tea_pct,
  plazo_meses, frecuencia, n_cuotas, fecha_desembolso, score_al_otorgar,
  banda, segmento, estado, fecha_cancelacion, created_at, updated_at
) on public.prestamos to authenticated;
grant update (estado, fecha_cancelacion) on public.prestamos to authenticated;

grant all on all tables in schema public to service_role;
grant usage on all sequences in schema public to authenticated, service_role;

-- anon no tiene ningún privilegio de tabla: el sistema exige login.
-- El servidor Next.js usa SUPABASE_SERVICE_ROLE_KEY (service_role) para leer
-- destino_latente y para escrituras sensibles; NUNCA se expone esa clave al cliente.
-- ============================================================================
-- Fin de 0001_esquema.sql
-- ============================================================================
