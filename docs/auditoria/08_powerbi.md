# 08 · Exportación OLAP para Power BI (Prompt A8)

- **Fecha:** 2026-11-30 (America/Lima).
- **Rama:** `auditoria-a8`, que sale de `auditoria-a7`.
- **Cómo se auditó:**
  - Se exportó el ZIP desde una cartera generada (modo local) y desde el **Supabase real** (solo lectura).
  - Se descomprimió y se validó cada CSV con un script.
  - Las medidas DAX se «ejecutaron» en TypeScript con la misma lógica que el DAX documentado y se compararon con los KPIs que muestra la app **el mismo día**.
- **Leyenda:** ✅ cumple · 🔧 corregido en A8 (con prueba).

---

## 1. Resultado por punto del prompt

| Punto | Resultado |
|---|---|
| 1. Validación del ZIP con un script | ✅ Claves únicas y no vacías en las 8 dimensiones y los 5 hechos. Integridad referencial de las 19 relaciones del modelo. `dim_fecha` continua del 1-ene-2025 a hoy (y más allá, por los vencimientos futuros). Columna `orden` en todas las dimensiones. UTF-8 válido con BOM solo al inicio. Punto decimal. Encabezados `snake_case`. Ninguna celda con saltos de línea |
| 2. Grano de cada hecho | ✅ En el LEEME y en POWERBI.md. 🔧 Se agregó qué fecha relaciona cada hecho (vencimiento, desembolso, creación) |
| 2. Relaciones 1:\* en una dirección, sin ambigüedad (constelación) | ✅ Un solo camino entre cada dimensión y cada hecho. 🔧 Se documentó que no hay que relacionar hechos entre sí ni `fecha_pago` |
| 2. Las medidas DAX reproducen los KPIs de la app (3 KPIs el mismo día) | 🔧 **2 medidas daban otra cifra y 1 KPI no se podía calcular** (H-71, H-72). Ahora coinciden **6 de 6** en la cartera de prueba y **3 de 3** con datos en el Supabase real |
| 3. Sin datos sensibles ni `destino_latente` | ✅ Ninguna columna de nombres, DNI, correo, contraseña, fecha de nacimiento o ingresos. Tampoco `destino_latente` ni la bitácora |

**Comparación en el Supabase real (300 clientes, 2026-11-30):**

| KPI | Medida DAX sobre el ZIP | App (panel del analista) |
|---|---:|---:|
| Ratio de mora simulado | 3,5051 % | 3,5051 % |
| Pagos a tiempo | 97,5943 % | 97,5943 % |
| Aprobación ágil | 49,2788 % | 49,2788 % |
| Cuotas en riesgo atendidas | 0 % | 0 % |
| Pago tras recordatorio | — (sin recordatorios aún) | — |
| Coincidencia ML vs IA | — (sin claves de IA) | — |

La mora 3,5051 % es la misma que dio la consulta SQL independiente en A4.

El ZIP real tiene:
- 20 082 cuotas, 26 323 movimientos, 416 préstamos y 416 solicitudes;
- 699 días de KPI y 2 063 fechas;
- un tiempo de armado de 0,7 s.

---

## 2. Hallazgos

### H-71 🟠 · Dos medidas DAX de la guía no daban los KPIs de la app

**Evidencia** (`docs/POWERBI.md` §4, versión anterior):
- **`Mora simulada %`** era `SUM(saldo_atrasado) / SUM(saldo_vigente)` sobre **todos los días**. En una tarjeta sin filtro de fecha daba una mora ponderada de 2025–2026, no la de hoy.
- **`Pagos a tiempo %`** contaba como «a tiempo» las cuotas **pagadas tarde** y dividía entre **todas** las cuotas, incluidas las que aún no vencen. El plan 4.3 define «cuotas pagadas hasta su vencimiento / cuotas exigibles».

**Corrección.** Ambas medidas usan la **fecha de corte** (`MAX(fact_kpi_diario[fecha])`, el día de la exportación) y las columnas que ya calcula la app. Coinciden con la app hasta la cuarta decimal.

### H-72 🟡 · Faltaban datos y medidas para 4 de los 9 KPIs

**Evidencia:**
- `fact_cuotas` no tenía la **fecha de pago**, así que «Pago tras recordatorio» (plan 4.3) no se podía calcular en Power BI.
- No había medidas para «Cuotas en riesgo atendidas» ni «Pago tras recordatorio».
- Las métricas fijas del C2 (recall 80 % y costo 193) y la mora real (4,44 %) no estaban documentadas.

**Corrección:**
- Nueva columna `fecha_pago` en `fact_cuotas`, como atributo sin relación.
- Medidas DAX para los **9 KPIs**: 6 calculadas con los CSV y 3 constantes con su fuente.

### H-73 🟡 · Tres definiciones distintas de «coincidencia ML vs IA»

**Evidencia:**
- El panel del analista contaba **todas** las opiniones: también las de clientes y las dos del modo doble.
- El panel del admin contaba todas las de solicitudes.
- El ZIP usaba la más reciente de cada solicitud.

Con una solicitud con dos opiniones el mismo día, los tres números diferían.

**Corrección.** `coincidenciaPorSolicitud()` (`lib/kpis-panel.ts`) es la **única** definición: la opinión válida más reciente de cada solicitud. La usan el panel del analista, el del admin y el exportador. `docs/KPIS.md` se actualizó.

### H-74 🟡 · La guía de carga tenía un paso imposible y no seguía el C2

**Evidencia:**
- Decía «ordenar `nombre_mes` por `orden`». Power BI no lo permite, porque `orden` tiene un valor distinto por día.
- Proponía «Múltiples archivos de texto/CSV», cuando el plan pide «carpeta + parámetro de ruta, como en el C2».
- No traía las 3–4 páginas nuevas con visual, campos y decisión, ni aclaraba que se conservan las 5 del C2.
- Decía que el exportador validaba solo las claves foráneas de `fact_prestamos`, cuando valida todas.

**Corrección.** `docs/POWERBI.md` fue reescrita:
- parámetro `RutaDatos` y código de Power Query con `Encoding = 65001` y cultura `en-US` para el punto decimal;
- relaciones con sus reglas para evitar ambigüedad;
- `nombre_mes` se ordena por `mes`;
- medidas para los 9 KPIs;
- 4 páginas nuevas: KPIs y metas, Cartera en el tiempo, Alertas y recordatorios, ML vs IA generativa.

### H-75 🔵 · El exportador hacía búsquedas lineales

**Corrección.** Cada cuota y cada movimiento buscaba su préstamo o billetera recorriendo la tabla entera. Ahora usa mapas: con la cartera real, el ZIP se arma en 0,7 s.

---

## 3. Pruebas nuevas

- `tests/export-validacion.test.ts` (6 comprobaciones; corre con `npm test`): formato, claves, integridad referencial, `dim_fecha`, datos sensibles y las **6 medidas DAX = KPIs de la app**. La cartera generada incluye recordatorios y una solicitud con dos opiniones. Antes de corregir fallaba «Pago tras recordatorio».
- `tests/auditoria/export_supabase.test.ts` (con `RS_PRUEBA_SUPABASE=1`, solo lectura): la misma comparación sobre el Supabase real.
- `tests/ayudas/powerbi.ts`: el lector de CSV y las medidas DAX en TypeScript, compartidos por las dos pruebas.

## 4. Verificación

- `npm test`: 23 archivos y 130 pruebas en verde. Lint y tipos sin errores, y el build es correcto.
- Comparación DAX vs app en el Supabase real: 6 de 6 iguales (3 con datos y 3 vacías en ambos lados).

## 5. Archivos tocados

- **Código:**
  - `lib/export/estrella.ts`: columna `fecha_pago`, mapas, coincidencia compartida y LEEME con las fechas de cada hecho.
  - `lib/kpis-panel.ts`: `coincidenciaPorSolicitud`.
  - `app/admin/page.tsx`.
- **Pruebas:**
  - `tests/export-validacion.test.ts`
  - `tests/auditoria/export_supabase.test.ts`
  - `tests/ayudas/powerbi.ts`
- **Documentos:**
  - `docs/POWERBI.md` (reescrita)
  - `docs/KPIS.md`
  - `docs/auditoria/08_powerbi.md`
  - `docs/auditoria/ESTADO.md`
