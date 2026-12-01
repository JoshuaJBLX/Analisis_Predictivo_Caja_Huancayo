# Diccionario de KPIs · RiesgoScore Huancayo

> **Prototipo académico · Universidad Continental · No es un canal oficial de Caja Huancayo · Datos simulados salvo las métricas UCI citadas.**

Todo indicador de la interfaz indica si su línea base es **real**, **oficial UCI** o **simulada**. Las metas propuestas por el grupo están rotuladas como tales y no deben presentarse como metas de la Caja.

---

## 1. Indicadores de negocio

| KPI | Fórmula implementada | Unidad | Línea base | Meta | Origen de la línea base |
|---|---|---|---|---|---|
| Ratio de mora (real) | Cartera atrasada / colocaciones | % | **4,44 %** (jun-2026) | ≤ 4,0 % (propuesta del grupo) | PCR · fuente real citada en `FUENTES.md` |
| Ratio de mora simulado | `saldo_atrasado / saldo_vigente`: saldo (capital pendiente, incluidas cuotas futuras) de los préstamos con **alguna cuota con más de 30 días de atraso** / saldo total vigente, calculado con lo conocido a esa fecha; los **castigados** (atraso > 120 días, S-21) quedan fuera | % | Primer cálculo del sistema | ≤ 4,0 % (propuesta del grupo) | Simulado · **no comparable con SBS**, ver S-19 |
| Saldo vigente | Suma del capital de cuotas no pagadas de préstamos desembolsados hasta la fecha | S/ | Primer cálculo | — | Simulado |
| Saldo atrasado | Suma del capital de cuotas en estado `vencida` | S/ | Primer cálculo | — | Simulado |
| Cuotas en riesgo atendidas | Cuotas en riesgo con recordatorio antes del vencimiento / cuotas en riesgo | % | Primer cálculo | ≥ 90 % (propuesta del grupo) | Simulado |
| Pago tras recordatorio | Cuotas pagadas entre 0 y 3 días después del vencimiento con recordatorio / cuotas con recordatorio | % | Primer cálculo | Monitorear | Simulado; meta no propuesta |
| Pagos a tiempo | Cuotas `pagada` o `pagada_tarde` con `fecha_pago ≤ fecha_vencimiento` / cuotas exigibles | % | Primer cálculo | Subir mes a mes | Simulado |
| Coincidencia ML vs LLM | Solicitudes cuya opinión de IA más reciente coincide con la banda del ML / solicitudes con opinión válida (auditoría A8: misma definición en el panel del analista, el del admin y `coincide_llm` del ZIP) | % | — | Monitoreo | Sistema (solo si hay proveedor configurado) |

**Implementación:** `lib/generador/kpis.ts` calcula la fila diaria; `ponerAlDia` la reescribe de forma idempotente. La tabla `kpi_diario` y el CSV `fact_kpi_diario.csv` contienen exactamente estos campos.

---

## 2. Diferencia con la definición SBS (importante)

La mora **real** de la Caja se mide con cartera atrasada (vencida + cobranza judicial) y umbrales de 15/30/30-90 días según el tipo de crédito. El indicador simulado **no los reproduce**:

- usa un solo umbral de 30 días de atraso para todos los tipos de crédito;
- castiga (saca del ratio) todo préstamo con más de 120 días de atraso (S-21);
- no hay cobranza judicial ni reprogramaciones;
- el denominador es el saldo de capital pendiente de la cartera simulada, no colocaciones contables.

### Consulta SQL de verificación (Supabase → SQL Editor)

Reproduce el KPI de **hoy** directamente desde las tablas. Debe dar lo mismo que la última fila de `kpi_diario` (auditoría A1, H-21):

```sql
with f as (select (now() at time zone 'America/Lima')::date as fecha),
c as (
  select c.prestamo_id, c.capital, c.fecha_vencimiento, f.fecha,
         (c.estado in ('pagada', 'pagada_tarde') and (c.fecha_pago is null or c.fecha_pago <= f.fecha)) as pagada
  from public.cuotas c join public.prestamos p on p.id = c.prestamo_id cross join f
  where p.fecha_desembolso <= f.fecha
),
s as (
  select prestamo_id,
         sum(capital) filter (where not pagada) as saldo,
         max(fecha - fecha_vencimiento) filter (where not pagada and fecha_vencimiento <= fecha) as atraso_max
  from c group by prestamo_id
)
-- Los castigados (atraso > 120 días, supuesto S-21) quedan fuera del ratio.
select round(100 * coalesce(sum(saldo) filter (where atraso_max > 30), 0) / nullif(sum(saldo), 0), 4) as mora_pct,
       sum(saldo) as saldo_vigente,
       coalesce(sum(saldo) filter (where atraso_max > 30), 0) as saldo_atrasado
from s
where coalesce(atraso_max, 0) <= 120;
-- Comparar con:
select fecha, round(mora_simulada, 4), saldo_vigente, saldo_atrasado
from public.kpi_diario order by fecha desc limit 1;
```

Por eso la interfaz lo rotula como **«mora simulada (S-19)»**. La decisión y cómo desactivarla están en `docs/SUPUESTOS.md`, fila S-19. Para comparar con la cifra real, usa el KPI «Ratio de mora (real)» de la portada, que sí es una cifra citada.

---

## 3. Indicadores del modelo oficial (UCI, inalterados)

| KPI | Fórmula | Valor oficial | Umbral / nota |
|---|---|---|---|
| AUC validación cruzada | Media de AUC en 5 pliegues estratificados | **0,804 ± 0,037** | Semilla 40129 |
| AUC prueba | AUC sobre las 300 filas de prueba | **0,731** | Sin reentrenamiento |
| Malos pagadores detectados (recall) | VP / (VP + FN) | **80,0 %** (72 de 90) | Umbral 0,15; línea base 48,9 % con umbral 0,50 |
| Costo de errores | FN × 5 + FP × 1 | **193** = 18·5 + 103·1 | Aprobar a todos costaría 450 |
| Aprobación ágil | Créditos en banda Baja / total | **41,5 %** (415 de 1 000) | Meta ≥ 40 % |
| Matriz de confusión | VN / FP / FN / VP | **107 / 103 / 18 / 72** | Prueba, umbral 0,15 |
| Bandas | Bajo / Medio / Alto | **415 / 332 / 253** | `p ≤ 0,15`, `0,15 < p ≤ 0,50`, `p > 0,50` |
| Segmentos K-Means | S1 / S2 / S3 | **287 / 516 / 197** | k = 3, silueta 0,349 |

Estas cifras provienen del Consolidado 2 y se verifican con `npm run ml:export`. El panel `/admin/modelos` las muestra junto con la comparación de algoritmos. El reentrenamiento local crea una versión inactiva nueva, pero **no modifica estas cifras**.

---

## 4. Cómo verificarlos en la demo

1. En `/admin`, revisa el estado del sistema y los conteos por tabla.
2. Genera una cartera en `/admin/generar` y ejecuta «Poner al día».
3. Compara el valor de `fact_kpi_diario.csv` en el ZIP con el panel: deben coincidir fecha por fecha.
4. En `/admin/modelos`, comprueba que las métricas oficiales siguen siendo las de la tabla anterior aunque hayas reentrenado.
5. En `/fuentes`, contrasta «real» vs «simulado» antes de mostrar cualquier cifra.

> Regla de oro para la sustentación: si un número no tiene `origen` en `config/parametros.json` o no aparece en `docs/FUENTES.md`, **no se presenta como dato de la Caja**.
