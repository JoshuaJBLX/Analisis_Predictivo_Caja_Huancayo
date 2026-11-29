# Exportación a Power BI · RiesgoScore Huancayo

> **Prototipo académico · Universidad Continental · No es un canal oficial de Caja Huancayo · Los CSV contienen clientes y movimientos simulados.**

La exportación se genera en el servidor desde el estado actual de la base. No se conecta directamente a Supabase: eso mantiene el ZIP autocontenido, reproducible y fácil de entregar al docente.

---

## 1. Cómo generar el ZIP

1. Ingresa como **admin** (`admin@demo.local`).
2. Si la cartera está recién generada, ejecuta **Poner al día** en `/admin` para que los KPIs estén al corriente.
3. Abre `/admin/exportar` y pulsa **Descargar ZIP**. También existe `POST /api/admin/exportar` para automatizarlo.
4. Se descarga `powerbi_export_YYYYMMDD.zip` (fecha de Lima). La acción queda registrada en la bitácora.

El exportador valida antes de comprimir: claves primarias no vacías y únicas, foreign keys existentes en `fact_prestamos`, y conteo exacto de filas por archivo. Si algo falla, la API devuelve un error en español y no entrega un ZIP incompleto.

---

## 2. Contenido del ZIP

### Hechos

| Archivo | Grano | Columnas principales |
|---|---|---|
| `fact_cuotas.csv` | una cuota | `cuota_id`, `prestamo_id`, `cliente_id`, `fecha`, `numero_cuota`, `capital`, `interes`, `monto`, `monto_pagado`, `estado_cuota`, `dias_atraso`, `tuvo_recordatorio` |
| `fact_prestamos.csv` | un préstamo | `prestamo_id`, `cliente_id`, `producto_id`, `solicitud_id`, `fecha`, `monto`, `tea`, `plazo_meses`, `frecuencia`, `n_cuotas`, `banda`, `segmento`, `estado` |
| `fact_movimientos.csv` | un movimiento de billetera | `movimiento_id`, `cliente_id`, `fecha`, `tipo`, `monto`, `medio`, `saldo_resultante` |
| `fact_solicitudes.csv` | una solicitud | `solicitud_id`, `cliente_id`, `producto_id`, `fecha`, `monto`, `prob_riesgo_bruta`, `prob_calibrada`, `banda`, `segmento`, `estado`, `coincide_llm` |
| `fact_kpi_diario.csv` | un día | `fecha`, `mora_simulada`, `saldo_vigente`, `saldo_atrasado`, `cuotas_exigibles`, `cuotas_vencidas`, `cuotas_pagadas_tiempo`, `cuotas_en_riesgo`, `recordatorios`, `pagos_tras_recordatorio` |

### Dimensiones

| Archivo | Clave | Notas |
|---|---|---|
| `dim_fecha.csv` | `fecha` | Continua desde `2025-01-01` hasta la última fecha de los hechos (incluye vencimientos futuros); incluye `anio`, `anio_iso`, `mes`, `nombre_mes`, `trimestre`, `semana_iso` (ISO-8601), `dia_semana`, `es_fin_de_mes`, `orden` |
| `dim_cliente.csv` | `cliente_id` | `codigo`, `region`, `origen`, `fecha_registro`, `segmento`, `edad`, `anios_residencia`, `vivienda`, `orden`. **No incluye DNI ni nombres.** |
| `dim_producto.csv` | `producto_id` | `codigo`, `nombre`, `tipo_sbs`, `tea_min`, `tea_max`, `origen` |
| `dim_frecuencia.csv` | `frecuencia` | `dias_entre_cuotas` (30/15/7/1) |
| `dim_banda.csv` | `banda` | Regla exacta y acción sugerida por banda |
| `dim_segmento.csv` | `segmento` | Descripción y estrategia de los tres segmentos K-Means |
| `dim_estado_cuota.csv` | `estado_cuota` | `pendiente`, `pagada`, `pagada_tarde`, `vencida`, `parcial` |
| `dim_region.csv` | `region` | Región del cliente; `origen = supuesto` (S-11) |

Además se incluye `LEEME.txt` con la fecha de exportación, el grano de cada tabla y el aviso de datos simulados.

> `destino_latente` **no se exporta**. Es un secreto de la simulación y tampoco es legible por cliente ni analista en la aplicación.

---

## 3. Importación en Power BI Desktop

1. **Obtener datos → Múltiples archivos de texto/CSV** y seleccionar todos los CSV del ZIP.
2. En Power Query, verificar que `fecha` se detecte como **Date** y los montos como **Decimal**. Los CSV son UTF-8 con BOM, separador coma, decimal punto y fin de línea CRLF. Antes de importar, valida que todas las FK existan: la exportación falla si alguna llave está vacía, duplicada o ausente en su dimensión.
3. Crear una tabla de fechas marcada como *Date table* usando `dim_fecha.csv`; ordenar `mes` por `orden` y `nombre_mes` por `orden` en las opciones de *Sort by column*.
4. Establecer relaciones **1:\*** (una dimensión → muchos hechos) sobre las claves indicadas:

   | Dimensión | Hechos relacionados |
   |---|---|
   | `dim_fecha` | los cinco hechos por su columna `fecha` |
   | `dim_cliente` | `fact_cuotas`, `fact_prestamos`, `fact_movimientos`, `fact_solicitudes` |
   | `dim_producto` | `fact_prestamos`, `fact_solicitudes` |
   | `dim_frecuencia` | `fact_prestamos`, `fact_solicitudes` por `frecuencia` |
   | `dim_banda` | `fact_prestamos`, `fact_solicitudes` |
   | `dim_segmento` | `fact_prestamos`, `fact_solicitudes` |
   | `dim_estado_cuota` | `fact_cuotas` |
   | `dim_region` | `dim_cliente` (por `region`) |

5. Marcar las relaciones como **una sola dirección** (dimensión filtra hecho) para evitar ambigüedad.
6. Guardar el `.pbix` fuera de la carpeta de recursos originales del C2.

---

## 4. Medidas sugeridas (Power BI / DAX)

```dax
Mora simulada % =
DIVIDE(
    SUM( fact_kpi_diario[saldo_atrasado] ),
    SUM( fact_kpi_diario[saldo_vigente] )
)

Aprobación ágil % =
DIVIDE(
    CALCULATE( COUNTROWS( fact_solicitudes ), dim_banda[banda] = "Bajo" ),
    COUNTROWS( fact_solicitudes )
)

Pagos a tiempo % =
DIVIDE(
    CALCULATE( COUNTROWS( fact_cuotas ), dim_estado_cuota[estado_cuota] IN { "pagada", "pagada_tarde" } ),
    COUNTROWS( fact_cuotas )
)

Coincidencia ML vs LLM (tri-estado) % =
VAR ConOpinion = FILTER( fact_solicitudes, fact_solicitudes[coincide_llm] >= 0 )
RETURN DIVIDE( SUMX( ConOpinion, fact_solicitudes[coincide_llm] ), COUNTROWS( ConOpinion ) )
```

`coincide_llm` es **tri-estado**: `1` coincide, `0` difiere, `-1` sin opinión válida. El denominador excluye `-1`; por eso el KPI de Power BI coincide con el panel `/admin`, que muestra «Acuerdo IA ↔ ML» calculado sobre `opiniones_ia` con veredicto y sin error.

> `Mora simulada %` usa la definición S-19; **no es el indicador SBS**. Etiqueta el visual como «Mora simulada (S-19), no comparable con SBS» y muestra por separado el 4,44 % real citado en `FUENTES.md`.

---

## 5. Dashboards sugeridos

- **Ejecutivo:** evolución de `mora_simulada`, saldo vigente/atrasado y meta ≤ 4 % (rotulada como propuesta del grupo).
- **Riesgo:** distribución de solicitudes por banda y segmento, AUC y matriz de confusión del modelo oficial, coincidencia ML vs LLM.
- **Cobranza:** cuotas vencidas por producto y frecuencia, recordatorios enviados, pagos tras recordatorio, pagos a tiempo.
- **Transparencia:** tabla de `FUENTES.md` con real / derivado / supuesto / simulado.

---

## 6. Actualización y límites

- Cada exportación sobrescribe el ZIP con la fecha del día; no hay connection string ni credenciales en el archivo.
- Para refrescar: ejecuta **Poner al día**, vuelve a exportar y en Power BI usa **Actualizar datos** (o reemplaza los CSV).
- El ZIP refleja el estado **local** si las variables de Supabase están vacías; refleja Supabase si están configuradas. En ambos casos el esquema de columnas es idéntico.
- Los DNI están enmascarados en la base y no se exportan; nombres y apellidos quedan fuera del modelo estrella.
