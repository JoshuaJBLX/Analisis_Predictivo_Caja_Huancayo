# Exportación a Power BI · RiesgoScore Huancayo

> **Prototipo académico · Universidad Continental · No es un canal oficial de Caja Huancayo · Los CSV contienen clientes y movimientos simulados.**

La exportación se genera en el servidor a partir del estado actual de la base, que es el **OLTP**. El resultado es un ZIP en esquema **constelación**: el **OLAP**. No se conecta directamente a Supabase, así que el ZIP es autocontenido, reproducible y fácil de entregar.

> Revisado en la auditoría A8 (2026-11-30). Las medidas de la sección 4 se probaron contra los KPIs que muestra la app el mismo día:
> - `tests/export-validacion.test.ts` compara 6 de 6 sobre una cartera generada;
> - `tests/auditoria/export_supabase.test.ts` compara la mora simulada (3,5051 %), los pagos a tiempo y la aprobación ágil en el Supabase real.

---

## 1. Cómo generar el ZIP

1. Entra como **admin** (botón «Entrar como admin» o `admin@demo.local`).
2. Si la cartera está recién generada, pulsa **Poner al día** en `/admin`, para que `fact_kpi_diario` llegue hasta hoy.
3. Abre `/admin/exportar` y pulsa **Descargar ZIP**. La ruta `POST /api/admin/exportar` (solo admin) permite automatizarlo.
4. Se descarga `powerbi_export_AAAAMMDD.zip` (fecha de Lima). La acción queda en la bitácora.

**Antes de comprimir, el exportador valida:**
- que las claves de las 8 dimensiones y los 5 hechos no estén vacías ni repetidas;
- que **todas** las claves foráneas de los hechos existan en su dimensión (20 relaciones).

Si algo falla, la API responde con un error en español y no entrega un ZIP incompleto.

---

## 2. Contenido del ZIP

**Formato:**
- UTF-8 con BOM al inicio de cada archivo (Power BI y Excel lo detectan y lo quitan).
- Separador coma, **punto decimal** y fin de línea CRLF.
- Encabezados en `snake_case`.
- Una celda vacía significa «sin dato».

### 2.1 Hechos (esquema constelación: comparten dimensiones)

| Archivo | Grano | Fecha que relaciona con `dim_fecha` | Columnas |
|---|---|---|---|
| `fact_cuotas.csv` | una cuota del cronograma | `fecha` = **vencimiento** | `cuota_id`, `prestamo_id`, `cliente_id`, `fecha`, `numero_cuota`, `capital`, `interes`, `monto`, `monto_pagado`, `estado_cuota`, `dias_atraso`, `tuvo_recordatorio` (1/0), `fecha_pago` |
| `fact_prestamos.csv` | un préstamo | `fecha` = **desembolso** | `prestamo_id`, `cliente_id`, `producto_id`, `solicitud_id`, `fecha`, `monto`, `tea`, `plazo_meses`, `frecuencia`, `n_cuotas`, `banda`, `segmento`, `estado` |
| `fact_movimientos.csv` | un movimiento de billetera | `fecha` del movimiento | `movimiento_id`, `cliente_id`, `fecha`, `tipo`, `monto`, `medio`, `saldo_resultante` |
| `fact_solicitudes.csv` | una solicitud de crédito | `fecha` de creación (hora de Lima) | `solicitud_id`, `cliente_id`, `producto_id`, `fecha`, `monto`, `plazo_meses`, `frecuencia`, `prob_riesgo_bruta`, `prob_calibrada`, `banda`, `segmento`, `estado`, `coincide_llm` |
| `fact_kpi_diario.csv` | un día | `fecha` | `id`, `fecha`, `mora_simulada` (en puntos porcentuales: 3,5 = 3,5 %), `saldo_vigente`, `saldo_atrasado`, `cuotas_exigibles`, `cuotas_vencidas`, `cuotas_pagadas_tiempo`, `cuotas_en_riesgo`, `recordatorios`, `pagos_tras_recordatorio` |

Notas sobre algunas columnas:
- **`fecha_pago`** (nueva en A8) es un atributo, no una relación: queda vacía si la cuota no se pagó. Sirve para el KPI «Pago tras recordatorio».
- **`coincide_llm`** es tri-estado: `1` coincide, `0` difiere y `-1` sin opinión válida. Cuenta la opinión válida **más reciente** de cada solicitud, igual que la app.

### 2.2 Dimensiones

| Archivo | Clave | Columnas |
|---|---|---|
| `dim_fecha.csv` | `fecha` | Continua desde `2025-01-01` hasta la última fecha de los hechos (incluye vencimientos futuros). Columnas: `anio`, `mes`, `nombre_mes`, `trimestre`, `semana_iso`, `anio_iso`, `dia_semana` (0 = domingo), `es_fin_de_mes`, `orden` |
| `dim_cliente.csv` | `cliente_id` | `codigo`, `region`, `origen`, `fecha_registro`, `segmento`, `edad`, `anios_residencia`, `vivienda`, `orden`. **Sin nombres, DNI, correo, fecha de nacimiento ni ingresos** |
| `dim_producto.csv` | `producto_id` | `codigo`, `nombre`, `tipo_sbs`, `tea_min`, `tea_max`, `origen`, `orden` |
| `dim_frecuencia.csv` | `frecuencia` | `dias_entre_cuotas` (30/15/7/1), `orden` |
| `dim_banda.csv` | `banda` | `orden`, `regla`, `accion` |
| `dim_segmento.csv` | `segmento` | `orden`, `descripcion`, `estrategia` |
| `dim_estado_cuota.csv` | `estado_cuota` | `pendiente`, `pagada`, `pagada_tarde`, `vencida`, `parcial`, `orden` |
| `dim_region.csv` | `region` | `orden`, `origen = supuesto` (S-11) |

`LEEME.txt` trae la fecha de exportación, el grano de cada tabla y el aviso de datos simulados.

> `destino_latente` (la verdad oculta del generador) **no se exporta**. Tampoco la bitácora, los textos libres del analista ni los datos personales. La auditoría A8 lo comprueba en `tests/export-validacion.test.ts`.

---

## 3. Carga en Power BI Desktop (carpeta + parámetro, como en el C2)

1. Descomprime el ZIP en una carpeta, por ejemplo `C:\RiesgoScore\powerbi_export_20261130\`.
2. **Inicio → Transformar datos → Administrar parámetros → Nuevo:**
   - Nombre: `RutaDatos`.
   - Tipo: **Texto**.
   - Valor actual: la carpeta, **terminada en `\`**.

   Es el mismo patrón que el C2 (`C2_CajaHuancayo_Dashboard.pbix`).
3. Por cada CSV: **Nueva consulta → Consulta en blanco → Editor avanzado**. Pega esto, cambiando el nombre del archivo y los tipos:

   ```powerquery
   let
       Origen = Csv.Document(
           File.Contents(RutaDatos & "fact_cuotas.csv"),
           [Delimiter = ",", Encoding = 65001, QuoteStyle = QuoteStyle.Csv]
       ),
       Encabezados = Table.PromoteHeaders(Origen, [PromoteAllScalars = true]),
       // "en-US" lee el punto decimal aunque Windows esté en español.
       Tipos = Table.TransformColumnTypes(Encabezados, {
           {"fecha", type date}, {"fecha_pago", type date},
           {"capital", type number}, {"interes", type number},
           {"monto", type number}, {"monto_pagado", type number},
           {"numero_cuota", Int64.Type}, {"dias_atraso", Int64.Type}, {"tuvo_recordatorio", Int64.Type}
       }, "en-US")
   in
       Tipos
   ```

   Dale a la consulta el mismo nombre del archivo, sin `.csv`. Por ejemplo, `fact_cuotas`.
4. **`dim_fecha`:**
   - Márcala como **tabla de fechas** (Herramientas de tabla → Marcar como tabla de fechas → columna `fecha`).
   - Ordena `nombre_mes` por **`mes`** (Herramientas de columna → Ordenar por columna).

   No se puede ordenar `nombre_mes` por `orden`: `orden` tiene un valor distinto para cada día y Power BI rechaza esa configuración.
5. **Otras dimensiones:** ordena `banda`, `segmento`, `estado_cuota`, `frecuencia` y `region` por su columna `orden`.
6. **Relaciones** (Vista de modelo):
   - todas **1 a varios (1:\*)**;
   - **dirección de filtro única**, de la dimensión al hecho;
   - todas **activas**.

   | Dimensión (lado 1) | Hecho o tabla (lado \*) | Columna |
   |---|---|---|
   | `dim_fecha` | `fact_cuotas`, `fact_prestamos`, `fact_movimientos`, `fact_solicitudes`, `fact_kpi_diario` | `fecha` |
   | `dim_cliente` | `fact_cuotas`, `fact_prestamos`, `fact_movimientos`, `fact_solicitudes` | `cliente_id` |
   | `dim_producto` | `fact_prestamos`, `fact_solicitudes` | `producto_id` |
   | `dim_frecuencia` | `fact_prestamos`, `fact_solicitudes` | `frecuencia` |
   | `dim_banda` | `fact_prestamos`, `fact_solicitudes` | `banda` |
   | `dim_segmento` | `fact_prestamos`, `fact_solicitudes` | `segmento` |
   | `dim_estado_cuota` | `fact_cuotas` | `estado_cuota` |
   | `dim_region` | `dim_cliente` (copo de nieve) | `region` |

   **Para que no haya ambigüedad:**
   - **No** relaciones hechos entre sí. `fact_cuotas.prestamo_id` y `fact_prestamos.solicitud_id` sirven para cruzar en Power Query si se necesita.
   - **No** relaciones `fecha_pago` con `dim_fecha`.
   - No actives el filtro en ambas direcciones.

   Así hay un solo camino entre cada dimensión y cada hecho.

---

## 4. Medidas DAX de los KPIs (plan 4.3)

Crea una tabla vacía `Medidas` y agrégale estas medidas. Formatea como **Porcentaje** las que terminan en `%`.

La **fecha de corte** es el último día procesado (`MAX(fact_kpi_diario[fecha])`), que es el día de la exportación. Así los indicadores «de hoy» coinciden con la app.

```dax
Fecha de corte = MAX ( fact_kpi_diario[fecha] )

-- 1. Ratio de mora simulado (S-19): saldo atrasado / saldo vigente del día de corte.
--    Antes de A8 sumaba TODOS los días; en una tarjeta sin filtro de fecha no daba la mora de hoy.
Mora simulada % =
VAR Corte = MAX ( fact_kpi_diario[fecha] )
RETURN
    DIVIDE (
        CALCULATE ( SUM ( fact_kpi_diario[saldo_atrasado] ), fact_kpi_diario[fecha] = Corte ),
        CALCULATE ( SUM ( fact_kpi_diario[saldo_vigente] ), fact_kpi_diario[fecha] = Corte )
    )

-- 2. Pagos a tiempo: cuotas pagadas hasta su vencimiento / cuotas exigibles, al día de corte.
--    Antes de A8 contaba las pagadas TARDE como «a tiempo» y dividía entre cuotas que aún no vencen.
Pagos a tiempo % =
VAR Corte = MAX ( fact_kpi_diario[fecha] )
RETURN
    DIVIDE (
        CALCULATE ( SUM ( fact_kpi_diario[cuotas_pagadas_tiempo] ), fact_kpi_diario[fecha] = Corte ),
        CALCULATE ( SUM ( fact_kpi_diario[cuotas_exigibles] ), fact_kpi_diario[fecha] = Corte )
    )

-- 3. Aprobación ágil: solicitudes en banda Baja / total de solicitudes.
Aprobación ágil % =
DIVIDE (
    CALCULATE ( COUNTROWS ( fact_solicitudes ), fact_solicitudes[banda] = "Bajo" ),
    COUNTROWS ( fact_solicitudes )
)

-- 4. Cuotas en riesgo atendidas: pendientes que vencen en los próximos 7 días con recordatorio.
Cuotas en riesgo atendidas % =
VAR Corte = CALCULATE ( MAX ( fact_kpi_diario[fecha] ), REMOVEFILTERS ( dim_fecha ) )
VAR EnRiesgo =
    CALCULATETABLE (
        fact_cuotas,
        REMOVEFILTERS ( dim_fecha ),
        fact_cuotas[estado_cuota] = "pendiente",
        fact_cuotas[fecha] >= Corte,
        fact_cuotas[fecha] <= Corte + 7
    )
RETURN
    DIVIDE ( COUNTROWS ( FILTER ( EnRiesgo, fact_cuotas[tuvo_recordatorio] = 1 ) ), COUNTROWS ( EnRiesgo ) )

-- 5. Pago tras recordatorio: con recordatorio y pagadas hasta 3 días después del vencimiento.
Pago tras recordatorio % =
VAR ConRecordatorio = CALCULATETABLE ( fact_cuotas, fact_cuotas[tuvo_recordatorio] = 1 )
VAR PagadasEnPlazo =
    FILTER (
        ConRecordatorio,
        NOT ISBLANK ( fact_cuotas[fecha_pago] )
            && fact_cuotas[fecha_pago] >= fact_cuotas[fecha]
            && fact_cuotas[fecha_pago] <= fact_cuotas[fecha] + 3
    )
RETURN DIVIDE ( COUNTROWS ( PagadasEnPlazo ), COUNTROWS ( ConRecordatorio ) )

-- 6. Coincidencia ML vs IA generativa (tri-estado; -1 no entra al denominador).
Coincidencia ML vs IA % =
VAR ConOpinion = FILTER ( fact_solicitudes, fact_solicitudes[coincide_llm] >= 0 )
RETURN DIVIDE ( SUMX ( ConOpinion, fact_solicitudes[coincide_llm] ), COUNTROWS ( ConOpinion ) )

-- 7 a 9. Constantes oficiales y reales: NO se recalculan con los CSV.
Mora real jun-2026 % = 0.0444          -- PCR, informe al 30-jun-2026, p. 8 (docs/FUENTES.md fila 14)
Recall oficial UCI % = DIVIDE ( 72, 72 + 18 )  -- C2: VP 72, FN 18 con umbral 0,15 (= 80,0 %)
Costo de errores UCI = 18 * 5 + 103    -- C2: 5·FN + FP = 193 (aprobar a todos = 450)

-- Meta de mora (propuesta del grupo, S-20; no es una meta de la Caja).
Meta mora % = 0.04
```

> - **Mora simulada:** usa la definición S-19 y **no es el indicador SBS**. Rotula el visual como «Mora simulada (S-19), no comparable con SBS» y muestra aparte el 4,44 % real con su fuente.
> - **Constantes:** el recall y el costo son las métricas oficiales del C2 sobre UCI. Las 5 páginas del C2 ya las muestran con sus tablas (`metricas_modelo`, `matriz_confusion`).

---

## 5. Páginas del dashboard

Las **5 páginas del C2 se conservan**: Contexto, Perfil, Modelo, K-Means y Decisiones. Se agregan 4 páginas con los datos de este sistema.

### 5.1 KPIs y metas

- **Visuales:**
  - 9 tarjetas, una por KPI (sección 4), con la meta debajo y un rótulo de origen: real, oficial UCI, simulado o propuesta del grupo;
  - una tabla con fórmula, línea base y meta (`docs/KPIS.md`).
- **Campos:** las medidas 1 a 9 y `[Meta mora %]`.
- **Decisión:** ¿se cumple la meta de mora y de cobranza preventiva? ¿Dónde hay que actuar primero?

### 5.2 Cartera en el tiempo

- **Visuales:**
  - gráfico de líneas `[Mora simulada %]` por `dim_fecha[fecha]` (jerarquía año-mes), con línea constante `[Meta mora %]` y referencia `[Mora real jun-2026 %]`;
  - columnas apiladas con `saldo_vigente` y `saldo_atrasado`;
  - segmentador de `dim_fecha[anio]`.
- **Campos:** `fact_kpi_diario`, `dim_fecha`.
- **Decisión:** ¿la mora sube o baja mes a mes? ¿Las acciones de admisión y cobranza la están bajando hacia ≤ 4 %?

### 5.3 Alertas y recordatorios

- **Visuales:**
  - tabla de cuotas pendientes que vencen en ≤ 7 días, de `fact_cuotas` filtrado con `estado_cuota = "pendiente"`: `dim_cliente[codigo]`, `fecha`, `monto`, `tuvo_recordatorio`;
  - tarjetas `[Cuotas en riesgo atendidas %]` y `[Pago tras recordatorio %]`;
  - barras de cuotas vencidas por `dim_estado_cuota` y por frecuencia.
- **Decisión:** ¿a quién recordar hoy? ¿Los recordatorios aumentan los pagos en plazo?

### 5.4 ML vs IA generativa

- **Visuales:**
  - barras de solicitudes por `dim_banda[banda]` (ordenada por `orden`) y por `dim_segmento`;
  - tarjeta `[Aprobación ágil %]`;
  - tarjeta `[Coincidencia ML vs IA %]`;
  - matriz `banda` × `coincide_llm`.
- **Decisión:** ¿la IA aporta una segunda mirada o solo repite al ML? ¿En qué banda discrepa más? Recuerda que la IA nunca cambia la decisión.

---

## 6. Actualización y límites

- Cada exportación se nombra con la fecha del día. El archivo no tiene cadena de conexión ni credenciales.
- **Para refrescar:**
  1. Pulsa **Poner al día**.
  2. Exporta otra vez.
  3. Descomprime en la carpeta de `RutaDatos` (o cambia el parámetro).
  4. Pulsa **Actualizar** en Power BI.
- El ZIP refleja Supabase si sus variables están configuradas y el modo local si no. El esquema de columnas es idéntico.
- **Tamaño de referencia** (Supabase, 300 clientes, 2026-11-30): 20 082 cuotas, 26 323 movimientos, 416 préstamos y 416 solicitudes, 699 días de KPI y 2 063 fechas (hasta el último vencimiento futuro). Se arma en menos de 1 s.
