-- ============================================================================
-- 0003_sincronizar_parametros.sql · Alinea la semilla con config/parametros.json
-- Prototipo académico · Universidad Continental · Datos de clientes simulados.
--
-- NO se editó 0001 ni 0002: esta migración los corrige hacia adelante.
-- Los códigos cortos de 0002 (PME/MIC/CON/HIP) se normalizan a los mismos
-- códigos que usa el generador TypeScript (pequena_empresa → PEQUENA_EMPRESA…).
-- Los rangos TEA vienen del tarifario V18 citado en docs/FUENTES.md; plazos y
-- montos sin publicar permanecen rotulados como supuesto (docs/SUPUESTOS.md).
--
-- IMPORTANTE: este archivo es SOLO CÓDIGO LOCAL. No se aplicó a Supabase remoto.
-- ============================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1. Catálogo de productos: columnas que la UI y el exportador OLAP consumen
-- ---------------------------------------------------------------------------
alter table public.productos
  add column if not exists mezcla_pct numeric(6,3),
  add column if not exists origen text not null default 'supuesto'
    check (origen in ('real', 'supuesto')),
  add column if not exists activo boolean not null default true,
  add column if not exists tea_min numeric(8,6)
    generated always as (tea_min_pct / 100) stored,
  add column if not exists tea_max numeric(8,6)
    generated always as (tea_max_pct / 100) stored;

comment on column public.productos.tea_min is
  'Fracción decimal derivada de tea_min_pct; la usa el motor TypeScript y fact_producto.';
comment on column public.productos.origen is
  'Origen del parámetro dominante del producto: real = citado en FUENTES.md; supuesto = justificado en SUPUESTOS.md.';

-- ---------------------------------------------------------------------------
-- 2. Normalización de códigos. Se amplía primero el CHECK para poder hacer UPDATE.
-- ---------------------------------------------------------------------------
alter table public.productos drop constraint if exists productos_codigo_check;

update public.productos set codigo = 'PEQUENA_EMPRESA' where codigo = 'PME';
update public.productos set codigo = 'MICROEMPRESA'  where codigo = 'MIC';
update public.productos set codigo = 'CONSUMO'       where codigo = 'CON';
update public.productos set codigo = 'HIPOTECARIO'   where codigo = 'HIP';

alter table public.productos add constraint productos_codigo_check
  check (codigo in ('PEQUENA_EMPRESA', 'MICROEMPRESA', 'CONSUMO', 'HIPOTECARIO'));

-- ---------------------------------------------------------------------------
-- 3. Valores exactos de config/parametros.json (fecha_consulta 2026-11-29).
--    La mezcla de pequeña empresa incluye medianas (0,41 %) + grandes (0,38 %)
--    para sumar 100,00 % en los cuatro productos del generador (supuesto S-01).
-- ---------------------------------------------------------------------------
update public.productos set
  nombre = 'Pequeña empresa', tipo_sbs = 'Pequeña empresa',
  frecuencias_permitidas = array['Mensual', 'Quincenal', 'Semanal', 'Diaria']::text[],
  plazo_min_meses = 1, plazo_max_meses = 60,
  monto_min_soles = 1000.00, monto_max_soles = 200000.00,
  tea_min_pct = 26.820, tea_max_pct = 114.130,
  mezcla_pct = 64.550, origen = 'supuesto',
  fuente = 'TEA: Caja Huancayo · Tarifario activo MN V18 (T-TAS-CMN-V18-20261101), p. 1. Plazos/montos: supuestos S-02 y S-03.',
  es_supuesto = true, activo = true
where codigo = 'PEQUENA_EMPRESA';

update public.productos set
  nombre = 'Microempresa', tipo_sbs = 'Microempresa',
  frecuencias_permitidas = array['Mensual', 'Quincenal', 'Semanal', 'Diaria']::text[],
  plazo_min_meses = 1, plazo_max_meses = 36,
  monto_min_soles = 500.00, monto_max_soles = 30000.00,
  tea_min_pct = 40.920, tea_max_pct = 114.130,
  mezcla_pct = 11.130, origen = 'supuesto',
  fuente = 'TEA: Caja Huancayo · Tarifario activo MN V18, p. 1 (Micro Micro). Plazos/montos: supuestos S-04 y S-05.',
  es_supuesto = true, activo = true
where codigo = 'MICROEMPRESA';

update public.productos set
  nombre = 'Consumo', tipo_sbs = 'Consumo',
  frecuencias_permitidas = array['Mensual', 'Quincenal', 'Semanal', 'Diaria']::text[],
  plazo_min_meses = 1, plazo_max_meses = 60,
  monto_min_soles = 500.00, monto_max_soles = 90000.00,
  tea_min_pct = 13.350, tea_max_pct = 114.130,
  mezcla_pct = 19.970, origen = 'supuesto',
  fuente = 'TEA: Caja Huancayo · Tarifario activo MN V18, p. 1 (Convenio). Plazo/monto: real (fichas Consumo y Credihogar); mínimo supuesto S-06.',
  es_supuesto = true, activo = true
where codigo = 'CONSUMO';

update public.productos set
  nombre = 'Hipotecario', tipo_sbs = 'Hipotecario',
  frecuencias_permitidas = array['Mensual', 'Quincenal', 'Semanal', 'Diaria']::text[],
  plazo_min_meses = 12, plazo_max_meses = 240,
  monto_min_soles = 20000.00, monto_max_soles = 500000.00,
  tea_min_pct = 9.900, tea_max_pct = 19.250,
  mezcla_pct = 4.350, origen = 'supuesto',
  fuente = 'TEA: Caja Huancayo · Tarifario activo MN V18, p. 2 (Mi Vivienda / Techo Propio). Plazos/montos: supuestos S-08 y S-09.',
  es_supuesto = true, activo = true
where codigo = 'HIPOTECARIO';

-- ---------------------------------------------------------------------------
-- 4. kpi_diario: nombres usados por lib/types.ts, lib/generador/kpis.ts y
--    lib/export/estrella.ts. Se conservan las columnas antiguas que no afectan.
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'kpi_diario'
               and column_name = 'mora_simulada_pct') then
    alter table public.kpi_diario rename column mora_simulada_pct to mora_simulada;
  end if;
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'kpi_diario'
               and column_name = 'cuotas_pagadas_a_tiempo') then
    alter table public.kpi_diario rename column cuotas_pagadas_a_tiempo to cuotas_pagadas_tiempo;
  end if;
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'kpi_diario'
               and column_name = 'recordatorios_enviados') then
    alter table public.kpi_diario rename column recordatorios_enviados to recordatorios;
  end if;
end $$;

alter table public.kpi_diario
  add column if not exists saldo_vigente numeric(14,2) not null default 0,
  add column if not exists saldo_atrasado numeric(14,2) not null default 0,
  add column if not exists pagos_tras_recordatorio integer not null default 0 check (pagos_tras_recordatorio >= 0);

comment on column public.kpi_diario.mora_simulada is
  'Simplificación S-19: saldo de cuotas vencidas / saldo exigible. NO es el indicador SBS de cartera atrasada.';

commit;

-- Verificación rápida:
--   select codigo, mezcla_pct, tea_min, tea_max from public.productos order by codigo;
-- Esperado: 4 filas, mezcla 11.130 + 19.970 + 4.350 + 64.550 = 100.000.
-- ============================================================================
-- Fin de 0003_sincronizar_parametros.sql
-- ============================================================================
