-- ============================================================================
-- 0002_semilla.sql · Catálogos mínimos y estado inicial del sistema
-- Prototipo académico · Universidad Continental · Datos de clientes simulados.
--
-- SINCRONIZACIÓN PENDIENTE:
--   Al escribir esta migración NO existe `config/parametros.json` en el repo.
--   Por eso los parámetros de productos (plazos, montos, TEA, frecuencias) son
--   SUPUESTOS DEL GRUPO, rotulados como tal en la columna `fuente` y con
--   `es_supuesto = true`. Cuando se cree `config/parametros.json`, se debe
--   sincronizar este archivo (nueva migración 0003, no editar esta) y crear
--   `docs/SUPUESTOS.md` con el origen de cada valor.
--
--   SÍ verificables / derivados de fuente citada:
--     · Ticket promedio ≈ S/ 14 124 = 9 393 MM / 665 064 deudores
--       (Memoria Anual 2025, pp. 36-45; cálculo propio del plan, sección 1.3).
--     · Bandas y segmentos: reglas y conteos del análisis UCI del Consolidado 2
--       (dataset South German Credit, DOI 10.24432/C5X89F), NO cifras de la Caja.
--
-- IMPORTANTE: este archivo es SOLO CÓDIGO LOCAL. No se aplicó a Supabase remoto.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Bandas de riesgo (regla del modelo oficial; umbrales 0,15 y 0,50)
--    Fuente: UCI/C2 · plan sección 1.2 y 03_PowerBI/datos/dim_banda.csv.
-- ---------------------------------------------------------------------------
insert into public.bandas_riesgo
  (codigo, orden, regla, accion, fuente, es_supuesto)
values
  ('Bajo',  1, 'Probabilidad < 0,15',
   'Aprobación ágil con menos requisitos',
   'UCI · C2 (modelo oficial; verificado en el notebook)', false),
  ('Medio', 2, '0,15 a 0,50',
   'Evaluación reforzada: verificar ingresos, pedir garante, ajustar monto o plazo',
   'UCI · C2 (modelo oficial; verificado en el notebook)', false),
  ('Alto',  3, 'Probabilidad ≥ 0,50',
   'Aprobar solo con garantía o garante; si no, reducir monto o rechazar',
   'UCI · C2 (modelo oficial; verificado en el notebook)', false)
on conflict (codigo) do nothing;

-- ---------------------------------------------------------------------------
-- 2. Segmentos K-Means (k = 3, silueta 0,349; UCI/C2)
-- ---------------------------------------------------------------------------
insert into public.segmentos_cartera
  (codigo, nombre, orden, descripcion, estrategia, fuente, es_supuesto)
values
  ('S1', 'Créditos grandes y largos', 1,
   'Plazos largos (35 meses) y montos altos',
   'Limitar plazos > 36 meses, exigir garante y seguimiento desde la primera cuota',
   'UCI · C2 (K-Means k=3, silueta 0,349)', false),
  ('S2', 'Jóvenes con créditos pequeños', 2,
   'Jóvenes (30 años) con créditos pequeños y cortos',
   'Créditos escalonados, cuenta de ahorro y educación financiera',
   'UCI · C2 (K-Means k=3, silueta 0,349)', false),
  ('S3', 'Adultos con créditos pequeños', 3,
   'Adultos (53 años) con créditos pequeños y cortos',
   'Fidelizar: ofertas preaprobadas y mejores tasas',
   'UCI · C2 (K-Means k=3, silueta 0,349)', false)
on conflict (codigo) do nothing;

-- ---------------------------------------------------------------------------
-- 3. Catálogo inicial de productos
--    Todos los rangos son SUPUESTOS: no hay tarifario verificado en el repo.
--    La mezcla de cartera propuesta en el plan (PE 63,76 % / CON 19,97 % /
--    MIC 11,13 %) tampoco está verificada: NO se carga aquí como dato real.
--    El ticket de referencia S/ 14 124 sí es derivado de la Memoria 2025.
-- ---------------------------------------------------------------------------
insert into public.productos
  (codigo, nombre, tipo_sbs, frecuencias_permitidas,
   plazo_min_meses, plazo_max_meses,
   monto_min_soles, monto_max_soles,
   tea_min_pct, tea_max_pct,
   monto_referencia_soles, fuente_monto_referencia,
   fuente, es_supuesto)
values
  ('PME', 'Pequeña empresa', 'Pequeña empresa',
   array['Mensual', 'Quincenal']::text[], 3, 60,
   1000.00, 200000.00, 18.000, 32.000,
   14124.00,
   'Real derivado: Memoria Anual 2025 (9 393 MM / 665 064 deudores)',
   'SUPUESTO del grupo: plazos, montos, TEA y frecuencias sin tarifario verificado', true),

  ('MIC', 'Microempresa', 'Microempresa',
   array['Mensual', 'Quincenal']::text[], 3, 48,
   500.00, 80000.00, 20.000, 36.000,
   14124.00,
   'Real derivado: Memoria Anual 2025 (9 393 MM / 665 064 deudores)',
   'SUPUESTO del grupo: plazos, montos, TEA y frecuencias sin tarifario verificado', true),

  ('CON', 'Consumo', 'Consumo',
   array['Mensual', 'Quincenal', 'Semanal']::text[], 3, 36,
   300.00, 40000.00, 25.000, 45.000,
   14124.00,
   'Real derivado: Memoria Anual 2025 (9 393 MM / 665 064 deudores)',
   'SUPUESTO del grupo: plazos, montos, TEA y frecuencias sin tarifario verificado', true),

  ('HIP', 'Hipotecario', 'Hipotecario',
   array['Mensual']::text[], 12, 240,
   10000.00, 800000.00, 10.000, 20.000,
   14124.00,
   'Real derivado: Memoria Anual 2025 (9 393 MM / 665 064 deudores)',
   'SUPUESTO del grupo: plazos, montos, TEA y frecuencias sin tarifario verificado', true)
on conflict (codigo) do nothing;

-- ---------------------------------------------------------------------------
-- 4. Modelo oficial activo (marcador de versión).
--    Las métricas son REALES del análisis UCI del C2; los coeficientes NO se
--    inventan: se dejan vacíos hasta importar ml/artifacts/logistica.json.
-- ---------------------------------------------------------------------------
insert into public.modelos
  (version, tipo, fecha, metricas, coeficientes, notas, activo)
values
  ('UCI_LOGISTICA_V1', 'oficial_uci', date '2026-11-28',
   jsonb_build_object(
     'origen', 'UCI South German Credit (DOI 10.24432/C5X89F) · C2',
     'auc_cv', 0.804,
     'auc_cv_desviacion', 0.037,
     'auc_prueba', 0.731,
     'umbral', 0.15,
     'recall', 0.800,
     'precision', 0.411,
     'exactitud', 0.597,
     'matriz', jsonb_build_object('vn', 107, 'fp', 103, 'fn', 18, 'vp', 72),
     'costo', 193,
     'bandas', jsonb_build_object(
       'Bajo', jsonb_build_object('n', 415, 'no_pago', 0.108),
       'Medio', jsonb_build_object('n', 332, 'no_pago', 0.310),
       'Alto', jsonb_build_object('n', 253, 'no_pago', 0.601)
     ),
     'kmeans', jsonb_build_object('k', 3, 'silueta', 0.349,
                                  'n', jsonb_build_object('S1', 287, 'S2', 516, 'S3', 197))
   ),
   '{}'::jsonb,
   'Coeficientes, media/desviación del escalador y orden one-hot pendientes de importar desde ml/artifacts/logistica.json. No se inventan valores.',
   true)
on conflict (version) do nothing;

-- ---------------------------------------------------------------------------
-- 5. Fila única de estado_sistema. ultima_fecha_procesada = 2024-12-31 para
--    que la primera puesta al día procese desde 2025-01-01 (zona America/Lima).
-- ---------------------------------------------------------------------------
insert into public.estado_sistema
  (id, ultima_fecha_procesada, lock, lock_adquirido_en, lock_adquirido_por, version_modelo_activo)
values
  (1, date '2024-12-31', false, null, null, 'UCI_LOGISTICA_V1')
on conflict (id) do nothing;

-- Verificación rápida tras aplicar la semilla:
--   select (select count(*) from public.productos) as productos,
--          (select count(*) from public.bandas_riesgo) as bandas,
--          (select count(*) from public.segmentos_cartera) as segmentos,
--          (select count(*) from public.estado_sistema) as filas_estado;
-- Esperado: 4 | 3 | 3 | 1
-- ============================================================================
-- Fin de 0002_semilla.sql
-- ============================================================================
