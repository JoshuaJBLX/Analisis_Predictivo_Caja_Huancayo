# Estado de auditoría · RiesgoScore Huancayo

- **Última actualización:** 2026-12-01 · Prompt **A12** (cierre) · **Auditoría terminada** · **URL: https://riesgoscore-huancayo.vercel.app**
- **Ramas:** `auditoria` (A0) → `auditoria-a1` (A1) → `auditoria-a2` (A2) → `auditoria-a3` (A3) → `auditoria-a4` (A4) → `auditoria-a5` (A5) → `auditoria-a6` (A6) → `auditoria-a7` (A7) → `auditoria-a8` (A8) → `auditoria-a9` (A9) → `auditoria-a10` (A10) → unidas en `main` (PR #1–#11, 2026-12-01) → `auditoria-a11` (A11, PR #12) → `auditoria-a12` (A12)
- **Informes:** [`00_inventario.md`](00_inventario.md) · [`01_calidad.md`](01_calidad.md) · [`02_funcional.md`](02_funcional.md) · [`03_ml.md`](03_ml.md) · [`04_generador.md`](04_generador.md) · [`05_seguridad.md`](05_seguridad.md) · [`06_llm.md`](06_llm.md) · [`07_datos_fuentes.md`](07_datos_fuentes.md) · [`08_powerbi.md`](08_powerbi.md) · [`09_ux_rendimiento.md`](09_ux_rendimiento.md) · [`10_predespliegue.md`](10_predespliegue.md) · [`11_produccion.md`](11_produccion.md) · **[`INFORME_FINAL.md`](INFORME_FINAL.md)** · [`../PREGUNTAS_DOCENTE.md`](../PREGUNTAS_DOCENTE.md)

## Avance por prompt

| Prompt | Tema | Estado |
|---|---|---|
| A0 | Arranque e inventario | ✅ Hecho |
| A1 | Build, calidad y pruebas (+ capa de datos Supabase, fórmula de mora y generador) | ✅ Hecho |
| A2 | Cumplimiento funcional por rol | ✅ Hecho (pendientes 🟡 no bloqueantes) |
| A3 | Exactitud del ML | ✅ Hecho (cifras oficiales del C2 intactas) |
| A4 | Generador y puesta al día | ✅ Hecho (renovaciones S-27 por decisión del dueño) |
| A5 | Seguridad | ✅ Hecho (H-15 queda para el dueño del repositorio) |
| A6 | IA generativa | ✅ Hecho sin claves (evaluación real y opiniones guardadas ⏳ cuando haya una clave) |
| A7 | Honestidad de datos y fuentes | ✅ Hecho (0 cifras reales sin fuente) |
| A8 | Exportación Power BI | ✅ Hecho (medidas DAX = KPIs de la app) |
| A9 | UX, accesibilidad y rendimiento | ✅ Hecho (paginación en el servidor, WCAG AA, 0 desbordes a 375 px) |
| A10 | Pre-despliegue | ✅ Hecho (región gru1, cron diario, ZIP por partes; Vercel se crea en A11) |
| A11 | Despliegue y verificación | ✅ Hecho (publicado en Vercel; guía docente completa en producción; IA con claves ❌ sin probar) |
| A12 | Informe final y preguntas del docente | ✅ Hecho (todos los 🔴/🟠 corregidos; 🟡/🔵 corregidos o aceptados con justificación) |

## Cierre de la auditoría (A12)

| Severidad | Hallazgos | Corregidos | Aceptados con justificación |
|---|---:|---:|---:|
| 🔴 Crítico | 7 | **7** | 0 |
| 🟠 Alto | 18 | **18** | 0 |
| 🟡 Medio | 44 | 41 | 3 (H-15, H-55, H-93) |
| 🔵 Bajo | 27 | 24 | 3 (H-13, H-25, H-42) |
| **Total** | **96** | **90** | **6** |

**Todos los 🔴 y 🟠 están corregidos.** Los 🟡/🔵 restantes están aceptados con su justificación en la tabla. No queda ningún hallazgo abierto. Resumen, limitaciones, matriz «rúbrica → evidencia» y entregables: [`INFORME_FINAL.md`](INFORME_FINAL.md).

## Verificaciones del auditor

| Verificación | Resultado | Fecha |
|---|---|---|
| `npm install` | OK, 0 vulnerabilidades | 2026-11-29 |
| `npm run lint` | 0 errores, 0 avisos | 2026-12-01 |
| `npm run typecheck` | 0 errores | 2026-12-01 |
| `npm test` | 28 archivos / 171 pruebas en verde (A12; las de integración, rutas, medición, rendimiento, contingencia, generación y evaluación real de la IA se activan aparte) | 2026-12-01 |
| Producción en Vercel (A11) | Guía docente con los 3 roles: todo ✅; 40 vistas a 375/1 280 px sin fallas; generador de 50 clientes en < 10 s; ZIP de 2,16 MB enviado por partes; cron 401 sin secreto y ejecutado a mano; región gru1; Supabase con 2 998 peticiones 2xx y 0 errores | 2026-12-01 |
| Producción en Supabase (solo lectura, A10) | Migraciones 0001–0004 aplicadas; RLS en 17/17 tablas; 3 cuentas demo; 300 clientes; 44 MB; asesores: 2 avisos aceptados con justificación | 2026-12-01 |
| ZIP de contingencia desde el Supabase real (`tests/auditoria/contingencia.test.ts`) | 1,84 MB con 300 clientes (≈ 6 KB por cliente), bajo el tope de 4,5 MB de Vercel; copia en `contingencia/` | 2026-12-01 |
| Recorrido automático de las 18 pantallas a 375 px y 1 280 px (Playwright, 500 clientes) | 40 vistas sin desbordes, sin letra < 12 px, sin fallas de contraste WCAG AA, sin campos sin nombre y con un solo `h1` | 2026-12-01 |
| Rendimiento con 500 clientes, versión de producción (`tests/auditoria/rendimiento.test.ts` y `curl`) | Páginas en 21–68 ms de servidor y ≤ 244 KB (≤ 29 KB comprimidas); antes la cartera pesaba 7 MB. Carga en frío desde el Supabase real: 4,96 s desde Lima (H-26) | 2026-12-01 |
| Índices en Supabase (`pg_indexes`, solo lectura) | Las 17 tablas tienen índice en `orden_fila` y Postgres lo usa | 2026-12-01 |
| ZIP de Power BI desde el Supabase real (`tests/auditoria/export_supabase.test.ts`) | Válido; mora 3,5051 %, pagos a tiempo 97,59 % y aprobación ágil 49,28 % iguales en DAX y en la app | 2026-11-30 |
| Honestidad de datos (`tests/datos-fuentes.test.ts`) | 83 valores con origen; cifras reales con fuente; S-01 a S-27 documentados; banner | 2026-11-30 |
| Modelos y límites de IA en las páginas oficiales (OpenRouter, Gemini) | Los 2 modelos configurados ya no existían; límites `:free` 20/min y 50/día confirmados | 2026-11-30 |
| IA con fallos simulados (`tests/ia-robustez.test.ts`) | 9/9: sin claves, 401, 429, tiempo agotado, no JSON, caché, cupo, modo demo | 2026-11-30 |
| RLS en Supabase real con los 3 roles + anónimo (`RS_PRUEBA_SUPABASE=1`, `tests/rls.integracion.test.ts`) | 9/9 en verde | 2026-11-30 |
| Rutas por rol por HTTP, servidor local (`tests/auditoria/rutas_roles.test.ts`) | 6/6 en verde: 401/403, cuota ajena, 12 entradas inválidas, topes 429 | 2026-11-30 |
| Claves en el historial de Git y en `.next/static` | Ninguna clave de servicio ni de IA; 0 valores privados en el navegador (ver H-55) | 2026-11-30 |
| `npm audit --omit=dev` | 0 vulnerabilidades | 2026-11-30 |
| Recorrido funcional A2 (navegador + API, 3 roles + público) | Ver `02_funcional.md`; repetido contra Supabase real | 2026-11-29 |
| `npm run build` | Correcto | 2026-11-30 |
| Golden ML: TS = Python en los 1 000 créditos | Error máximo < 1e-6 | 2026-11-30 |
| Capa 3: entrenamiento TS = scikit-learn (misma partición C2) | AUC 0,731 = 0,731; matriz 107/103/18/72 idéntica | 2026-11-30 |
| «Reentrenar» con la cartera simulada en Supabase real | 386 préstamos; tabla oficial vs reentrenado visible | 2026-11-30 |
| Auditoría del generador con 300 clientes (`RS_N_GENERADOR=300`) | 15/15 en verde: determinismo, solo agrega, fechas, amortización, billetera, perfil, distribuciones, puesta al día | 2026-11-30 |
| Mora simulada, 6 semillas × 300 clientes | Hoy: 4,09 % de promedio (2,55 %–5,71 %) vs 4,44 % real; 0 pagadores en mora | 2026-11-30 |
| Integración con Supabase real (`RS_PRUEBA_SUPABASE=1`) | 4/4 en verde | 2026-11-29 |
| Humo HTTP en modo Supabase (3 roles) | 21/21 casos como se esperaba | 2026-11-29 |
| Avisos de seguridad de Supabase | Solo 1 informativo (aceptado, H-25) | 2026-11-29 |

## Tabla de hallazgos

Severidad: 🔴 crítico · 🟠 alto · 🟡 medio · 🔵 bajo.

| ID | Sev. | Hallazgo | Evidencia | Estado |
|---|---|---|---|---|
| H-01 | 🔴 | El modo Supabase no podía escribir: el esquema SQL (IDs numéricos, otras columnas) no coincidía con el código. | Reproducido en el proyecto real: `22P02 invalid input syntax for type bigint`; `tests/esquema.test.ts` falla con el `0001` viejo | ✅ **Corregido** (A1): `0001` reescrito como espejo de `lib/types.ts`; prueba `esquema.test.ts` + integración |
| H-02 | 🔴 | El modo local no puede guardar en Vercel (disco de solo lectura). | `lib/db/store.ts` (escritura de `data/base.json`) | ✅ **Corregido** (A1): producción usa Supabase y el modo local en Vercel da un error claro |
| H-03 | 🔴 | Lecturas truncadas a 1 000 filas por tabla. | 50 clientes = 1 567 cuotas y 3 065 movimientos | ✅ **Corregido** (A1): lectura paginada; la integración lo verifica con más de 1 000 filas |
| H-04 | 🟠 | Caché y bloqueo solo dentro de una instancia; escrituras perdidas entre instancias. | `lib/db/store.ts` (versión anterior) | ✅ **Corregido** (A1): bloqueo y versión en la base (`0003_concurrencia.sql`); 10 escrituras simultáneas desde 2 instancias = 10 |
| H-05 | 🟠 | Registro en Supabase sin cliente ni billetera; sin cuentas demo; notificación al analista solo en local. | `lib/auth.ts`, `app/api/cliente/solicitud/route.ts` (versión anterior) | ✅ **Corregido** (A1): verificado por HTTP y SQL |
| H-06 | 🟠 | La puesta al día no se ejecutaba al entrar. | Solo existía el POST de admin | ✅ **Corregido** (A1): `after()` en los 3 layouts |
| H-07 | 🟡 | Prueba golden compara 300 probabilidades, no las 1 000. | `tests/golden.test.ts:54-63` | ✅ **Corregido** (A3): columna `prob_modelo_final` en el golden; los 1 000 coinciden con error < 1e-6 |
| H-08 | 🟠 | Falta la prueba de la Capa 3 (AUC TS = scikit-learn ± 0,01). | Sin prueba de `lib/ml/entrenar.ts` | ✅ **Corregido** (A3): `tests/entrenar.test.ts` con la partición exacta del C2: AUC 0,731 = 0,731 y matriz idéntica |
| H-09 | 🟡 | Falta prueba automatizada de RLS con los 3 roles. | `docs/RLS_PRUEBAS.md` (marcado como desactualizado) | ✅ **Corregido** (A5): `tests/rls.integracion.test.ts` 9/9 contra el Supabase real; documento reescrito |
| H-10 | 🟡 | No hay contador de cupo diario del LLM para el admin. | `lib/llm/servicio.ts` | ✅ **Corregido** (A5 + A6): cada pedido real queda en la bitácora; el panel del admin muestra el cupo de hoy por proveedor y el sistema salta un proveedor agotado |
| H-11 | 🟡 | Falta el texto obligatorio de la Capa 3. | `components/admin/acciones-modelo.tsx:84` | ✅ **Corregido** (A2): texto literal del plan 5.4 en Admin → Modelos |
| H-12 | 🔵 | `__pycache__` versionado en Git. | `ml/scripts/__pycache__/…pyc` | ✅ **Corregido** (A1): quitado del índice y excluido en `.gitignore` |
| H-13 | 🔵 | El plan maestro está en la raíz y no en `docs/`; hay copias duplicadas. | Raíz del repo | **Aceptado**: son los enunciados originales del curso (plan maestro y plan de auditoría) y se conservan tal como se entregaron; no afectan a la app |
| H-14 | 🔵 | Cliente registrado: edad solo por año; DNI fijo `****0000`; clave `Threshold` inconsistente. | `lib/auth.ts`, `lib/db/store.ts` | ✅ Edad y `Threshold`→`umbral` corregidos. DNI fijo **aceptado**: el registro no pide DNI (dato ficticio enmascarado) |
| H-15 | 🟡 | El repositorio de GitHub es **público**; el plan (Prompt 0) pedía privado. Todo lo que se suba es visible. | API de GitHub: `"private": false` | **Aceptado con justificación**: el docente y la versión publicada necesitan acceso; A5, A10 y A11 verificaron que no hay claves activas en el historial ni en lo publicado. La decisión final de hacerlo privado es de JoshuaJBLX |
| H-16 | 🟡 | Fechas de negocio tomadas en UTC (después de las 7 p. m. en Lima daban "mañana"). | `lib/auth.ts` (fecha de registro), `lib/export/estrella.ts` (fecha de solicitud) | ✅ **Corregido** (A1): `fechaLimaDe()` + prueba |
| H-17 | 🟡 | El registro aceptaba menores de edad (los convertía en 18). | `lib/auth.ts` (`Math.max(18, …)`) | ✅ **Corregido** (A1): rechaza menores de 18; verificado por HTTP |
| H-18 | 🟡 | Mensajes de validación en inglés ("Too small: expected number to be >=50"). | `POST /api/cliente/recarga` con monto 25 | ✅ **Corregido en A9**: «Revisa los datos: El monto debe ser como mínimo 50.» (`lib/validacion.ts`) |
| H-19 | 🟡 | En la cartera generada, la fecha de cada solicitud era el **día de la generación** (`created_at`) y no la del desembolso: en Power BI todas caían el mismo día. | `lib/generador/cartera.ts` (versión anterior) | ✅ **Corregido** (A1): fecha de 1 a 5 días antes del desembolso; prueba en `tests/cartera.test.ts` |
| H-20 | 🟡 | `estimarFilas` subestimaba: suponía 26 movimientos y 30 cuotas por cliente; hay unos 65 y 62. | `lib/generador/cartera.ts` (`estimarFilas`) | ✅ **Corregido** (A1): promedios medidos; la prueba exige un error menor al 25 % |
| H-21 | 🔴 | **Mora simulada falsa: siempre 0 % o 100 %.** El denominador solo sumaba las cuotas vencidas (las mismas del numerador) y el histórico usaba estados futuros. No cumplía el plan 4.3 ni S-19. | SQL en la base real: 698 días con 2 valores distintos; `lib/generador/kpis.ts` (versión anterior) | ✅ **Corregido** (A1): fórmula del plan 4.3 "a la fecha" + recálculo automático (`version_kpi`). La app y una consulta SQL independiente coinciden exactamente; el histórico ahora tiene 273 valores. 5 de las 7 pruebas nuevas fallan con la fórmula vieja |
| H-28 | 🔴 | **La cartera generada se vaciaba:** todo préstamo terminaba antes de hoy y el ingreso no alcanzaba para pagar, así que la mora de hoy daba 93 %–100 %, con 11 a 17 pagadores en mora por semilla. | SQL en la base real (50 clientes) y medición local con 3 semillas; `lib/generador/cartera.ts` (versión anterior) | ✅ **Corregido** (A1): renovación S-22, ingreso S-23, castigo S-21 y π' = 0,15 (S-16). Ahora hay 58 %–63 % de préstamos con saldo hoy, 0 pagadores en mora y la mora de hoy da en promedio 4,5 % (6 semillas). 8 pruebas nuevas, que fallan con el generador viejo. Cartera de Supabase regenerada (300 clientes): mora de hoy de 5,42 %, idéntica a la consulta SQL independiente |
| H-22 | 🔵 | ESLint revisaba `.venv` (3 avisos). | `eslint.config.mjs` | ✅ **Corregido** (A1) |
| H-23 | 🔵 | Notificación de nueva solicitud a analistas solo en modo local. | `app/api/cliente/solicitud/route.ts` | ✅ **Corregido** (A1, junto con H-05) |
| H-24 | 🟡 | El "lock" de `estado_sistema` en la puesta al día nunca se guardaba en verdadero (se ponía y quitaba en la misma operación). | `lib/generador/ponerAlDia.ts` | ✅ **Corregido** por el bloqueo en la base (H-04) |
| H-25 | 🔵 | Aviso de Supabase: `control_concurrencia` tiene RLS sin políticas. | Security Advisor | **Aceptado**: es intencional, solo la usa el servidor con la clave secreta |
| H-26 | 🟡 | Escrituras de unos 1,8 s por la distancia a la base (São Paulo). | Log de `next dev`; en A9, carga en frío de 4,96 s desde Lima (`tests/auditoria/rendimiento.test.ts`); sin configuración Vercel usaría `iad1` (Washington) | ✅ **Corregido** (A10–A11): funciones en `gru1` (cabecera `…::gru1::…`; Supabase ve las consultas desde GRU). Primera carga fría 5–9 s; páginas siguientes 0,5–1 s |
| H-27 | 🔵 | Límites de recarga (S/ 50 a 5 000) fijos en el código, sin origen en `parametros.json`. | `app/api/cliente/recarga/route.ts:8` | ✅ **Corregido** (A7): `simulacion.recarga_min_soles` / `recarga_max_soles` (S-12); mensaje en español |

### Hallazgos de A2 (recorrido funcional)

| ID | Sev. | Hallazgo | Evidencia | Estado |
|---|---|---|---|---|
| H-29 | 🔴 | En modo local, las páginas no veían lo que guardaban las rutas: cada parte del servidor tenía su propia copia de la base y nunca la releía (admin: 150 clientes generados, panel en 0; clienta registrada «sin cliente asociado»). | Navegador + `data/base.json`; `lib/db/store.ts` (`leerLocal`) | ✅ **Corregido**: relectura por fecha de modificación; prueba que falla con el código anterior |
| H-30 | 🔴 | TEA real del tarifario mostrada 100 veces más chica («0.27 % – 1.14 %» en vez de 26,82 % – 114,13 %). | `components/cliente/formulario-solicitud.tsx:159` | ✅ **Corregido** + `tests/formato.test.ts` |
| H-31 | 🟡 | Fechas de marcas de tiempo mostradas en UTC («30/11» siendo 29 en Lima). | `components/formato.ts` (`fechaCorta`) | ✅ **Corregido** + prueba |
| H-32 | 🟠 | El docente no podía entrar: el login decía que la contraseña demo «la define el docente». | `components/auth/formulario-acceso.tsx` | ✅ **Corregido** (decisión del dueño): botones de acceso de un clic (`/api/auth/demo`); la contraseña no sale del servidor. Abuso limitado en A5 con topes diarios (H-61) |
| H-33 | 🟠 | Chat del analista sin claves de IA → error 500. | `POST /api/ia/chat` | ✅ **Corregido**: respaldo sin IA con la misma lista blanca; aviso amable si no reconoce la pregunta |
| H-34 | 🟠 | El perfil no seguía el formulario 5.3 (categorías alemanas en crudo, campos calculados elegibles, sin ingreso, no exigido antes de solicitar); los clientes nuevos se evaluaban con un perfil pesimista por defecto. Además, un valor por defecto inválido (`"Ninguna"`). | Navegador; `components/cliente/formulario-perfil.tsx`, `lib/auth.ts` | ✅ **Corregido**: `lib/perfil53.ts` + perfil obligatorio + cálculo de cuota/ingreso y n.º de créditos; `tests/perfil53.test.ts` |
| H-35 | 🟠 | Panel del analista sin los 9 KPIs del plan 4.3 (fórmula, línea base, meta) y sin evolución desde ene-2025. | `app/analista/page.tsx` | ✅ **Corregido**: `lib/kpis-panel.ts`, tabla de 9 KPIs y serie mensual |
| H-36 | 🟠 | No existían las alertas preventivas ≤ 7 días con nivel de riesgo y acción sugerida (plan 5.5). | `app/analista/cartera/page.tsx` | ✅ **Corregido**: `lib/alertas.ts` (regla S-24) + `TablaAlertas`; `tests/alertas.test.ts` |
| H-37 | 🟡 | Admin sin historial de corridas, progreso por lotes ni tamaño de la base; bitácora sin filtros. | `/admin`, `/admin/generar` | ✅ **Corregido en A12**: historial de corridas, tamaño aproximado de la base y bitácora con filtro por acción (`lib/vistas/admin.ts`, `tests/admin-panel.test.ts`). El progreso por lotes se **acepta** como una sola operación: una semilla = una cartera reproducible; 50 clientes tardan < 10 s en producción |
| H-38 | 🟡 | Las solicitudes generadas no tienen factores explicativos («Sin factores relevantes»). | `lib/generador/cartera.ts` (`factores: []`) | ✅ **Corregido** (A4): factores del modelo oficial en cada solicitud generada o renovada |
| H-39 | 🟡 | Las billeteras simuladas acumulan saldos muy altos (cobertura de más de 100 veces la cuota). | Alertas en local | ✅ **Corregido** (A4, S-26): uso del préstamo y reinversión del excedente; la billetera cubre 2,2 meses de cuotas (mediana) |
| H-40 | 🟡 | «Reentrenar» usa los 1 000 datos UCI y no la cartera simulada (plan 5.4); AUC TS 0,759 frente a 0,731 de scikit-learn. | `POST /api/admin/modelo/reentrenar` | ✅ **Corregido** (A3): entrena con los préstamos simulados (objetivo > 30 días de atraso) y muestra «oficial vs reentrenado». El 0,759 venía de otra partición (ver H-08) |

### Hallazgos de A3 (exactitud del ML)

| ID | Sev. | Hallazgo | Evidencia | Estado |
|---|---|---|---|---|
| H-41 | 🟡 | `MODELOS.md` minimizaba que Gradient Boosting ganó en la prueba (AUC 0,750 vs 0,731; costo 181 vs 193). | `docs/MODELOS.md` §5 | ✅ **Corregido**: se explica que la elección fue por validación cruzada (0,804 vs 0,787) y que la diferencia está dentro del ruido |
| H-42 | 🔵 | Borde heredado del C2: p = 0,15 exacto sería banda Bajo pero «riesgoso» para el umbral. | `lib/ml/artifacts.ts` (`bandaDe`) y `lib/ml/entrenar.ts` (`evaluar`) | **Aceptado**: no ocurre en los 1 000 casos (la más cercana está a 0,0004); documentado en `MODELOS.md` §6 |
| H-43 | 🔵 | Faltaba una prueba de que los factores «sube / baja» suman el logit. | Sin prueba de `explicar()` | ✅ **Corregido**: `tests/explicacion.test.ts` |

### Hallazgos de A4 (generador y puesta al día)

| ID | Sev. | Hallazgo | Evidencia | Estado |
|---|---|---|---|---|
| H-44 | 🟠 | Los montos no seguían S-13 (lineal en vez de lognormal anclada al ticket): préstamos ~7 veces el ticket real e ingresos sobre S/ 12 000 en 122 de 150 clientes. | `montoDesdeUCI` (versión anterior de `lib/generador/cartera.ts`) | ✅ **Corregido**: `lib/ml/montos.ts` + capacidad de pago; media S/ 11 704 |
| H-45 | 🟠 | La mora simulada se disparaba con los días (≈5 % → 15–21 % en 90 días): sin renovaciones y con morosos que fallaban desde la siguiente cuota. | Medición con reloj adelantado, 3 semillas | ✅ **Corregido**: S-27 (decisión del dueño) + `cuotaDeFalla` compartida; 1–8 % durante 180 días |
| H-46 | 🟡 | Préstamos fuera de los límites del producto (hipotecarios diarios de 4 meses con mínimo de 12). | `tests/generador.test.ts` (distribuciones) | ✅ **Corregido**: frecuencias compatibles y plazo mínimo |
| H-47 | 🟡 | Perfil incoherente con lo generado: créditos fuera de categoría (16/150), «Retrasos» sin préstamo anterior con atraso (3/6), cuota/ingreso fuera de rango (1/150). | `tests/generador.test.ts` (perfil) | ✅ **Corregido** (plan 5.2.7): 0/300 en los tres |
| H-48 | 🟡 | Un buen pagador sin saldo quedaba en mora para siempre (1 de 6 semillas). | `medir_cartera` semilla 1 | ✅ **Corregido**: cobra la cuota con el siguiente ingreso |
| H-49 | 🟡 | Generar sobre una cartera desactualizada marcaba «al día» sin procesar y dejaba cuotas pendientes para siempre. | `generarCorrida` y `procesarDia` (versión anterior) | ✅ **Corregido** + prueba |
| H-50 | 🔵 | Fecha de nacimiento que no cuadraba con la edad (1 de cada 12). | `tests/generador.test.ts` | ✅ **Corregido** |
| H-51 | 🔵 | La suma de capitales difería del monto en S/ 0,01–0,02. | `lib/generador/amortizacion.ts` | ✅ **Corregido**: cálculo en céntimos |
| H-52 | 🟡 | El aviso de 500 MB solo miraba la corrida nueva (nunca saltaba). | `estimarFilas` | ✅ **Corregido**: suma la base actual; muestra «Base después de generar» |
| H-53 | 🔵 | Puesta al día con búsquedas lineales (cada cuota recorría todos los préstamos). | `procesarDia` | ✅ **Corregido**: mapas; 75 días × 100 clientes ≈ 0,4 s |
| H-54 | 🔵 | Reentrenar (A3) buscaba el producto solo por código; en modo local usaba un rango de montos por defecto. | `filasDeCartera` | ✅ **Corregido**: la traducción acepta id o código |

### Hallazgos de A5 (seguridad)

| ID | Sev. | Hallazgo | Evidencia | Estado |
|---|---|---|---|---|
| H-55 | 🟡 | El primer commit publicó un `AUTH_SECRET` real en `.env.example` (sigue en el historial público). | Commit `f6fc03f` | **Aceptado (mitigado)**: solo firma sesiones del modo local; producción usa Supabase Auth; `.env.local` usa otro valor. No reutilizarlo nunca |
| H-56 | 🟠 | La acción de servidor `estimarFilasServidor` leía la base completa sin pedir sesión. | `app/admin/generar/acciones.ts` | ✅ **Corregido**: exige admin |
| H-57 | 🔵 | Rol equivocado respondía 401 en vez de 403. | `lib/api.ts` | ✅ **Corregido** + prueba por HTTP |
| H-58 | 🟡 | La solicitud aceptaba un n.º de cuotas incoherente con el plazo (12 meses con 240 cuotas); textos sin largo máximo. | `POST /api/cliente/solicitud` | ✅ **Corregido**: cuotas calculadas en el servidor |
| H-59 | 🟡 | La región del registro (texto libre) llegaba al prompt de la IA. | `app/api/ia/opinion/route.ts` | ✅ **Corregido**: lista cerrada de 25 regiones (`lib/regiones.ts`) |
| H-60 | 🟡 | Contraseña y correo sin largo máximo, semilla negativa aceptada, JSON roto → 500. | Rutas de registro, login, generar | ✅ **Corregido**: máximos y 400 |
| H-61 | 🟠 | Sin topes contra abuso con el acceso demo de un clic (H-32): generador, IA, recargas, solicitudes, recordatorios y registros. | Sin límites en el código | ✅ **Corregido**: `lib/limites.ts`, 429 en español |
| H-62 | 🔵 | Sin cabeceras de seguridad (clickjacking) y con `X-Powered-By`. | `next.config.ts` | ✅ **Corregido** y verificado con `curl` |

### Hallazgos de A6 (IA generativa)

| ID | Sev. | Hallazgo | Evidencia | Estado |
|---|---|---|---|---|
| H-63 | 🟠 | Los modelos por defecto ya no existían: `deepseek/deepseek-r1-0528:free` salió del catálogo de OpenRouter y `gemini-2.0-flash` se apagó el 1-jun-2026. La IA no habría funcionado aunque hubiera claves. | openrouter.ai/api/v1/models; página de deprecaciones de Gemini | ✅ **Corregido**: `google/gemma-4-31b-it:free` (+ respaldo) y `gemini-3.5-flash-lite`; JSON pedido directo |
| H-64 | 🟠 | La segunda opinión solo probaba el primer proveedor: nunca usaba el respaldo Gemini. | `segundaOpinion` (`proveedores.slice(0, 1)`) | ✅ **Corregido** + prueba 401 → Gemini |
| H-65 | 🟡 | No existía la evaluación LLM vs logística exigida en `MODELOS.md`. | `docs/MODELOS.md` §8 («otro agente completará») | ✅ **Corregido (2026-12-02)**: evaluación real con 60 casos de prueba: IA AUC 0,667 · recall 44 % · costo 61; logística AUC 0,820 · recall 89 % · costo 29; acuerdo 63 % (`ml/evaluacion/llm_vs_logistica.json`, `docs/MODELOS.md` §8.3). 9 opiniones guardadas para el modo demo |
| H-66 | 🟡 | Sin modo demo: al día siguiente, sin cupo o clave, no se veía ninguna opinión. | Caché solo del mismo día | ✅ **Corregido**: se muestra la última opinión válida guardada con su fecha; precálculo ⏳ (`RS_PRECALCULAR_OPINIONES=1`) |

### Hallazgos de A7 (honestidad de datos y fuentes)

| ID | Sev. | Hallazgo | Evidencia | Estado |
|---|---|---|---|---|
| H-67 | 🟡 | La página «Real vs simulado» decía «1 supuesto declarado» (hay 27), mostraba «—» en los umbrales SBS, tenía una errata y no listaba los supuestos. | Navegador, `app/fuentes/page.tsx` | ✅ **Corregido**: tabla de los 27 supuestos leída de SUPUESTOS.md; valores agrupados completos; «real · derivado» |
| H-68 | 🟡 | La fuente de los 120 días de castigo (S-21) no estaba verificada. | `SUPUESTOS.md` S-21 («se verifica en A7») | ✅ **Verificado**: Glosario SBS SF-0002, «Pérdida: atraso mayor a 120 días calendario» (pequeña, micro y consumo); FUENTES.md fila 35 |
| H-69 | 🔵 | Un valor sin origen (`calibration.formula_origen`) y la serie de 11 CMAC sin fuente pública nombrada. | `tests/datos-fuentes.test.ts` | ✅ **Corregido** |
| H-70 | 🔵 | La guía del docente decía π' = 4,4 % (desde A1 es 15 %). | `docs/GUIA_DOCENTE.md` | ✅ **Corregido** |

### Hallazgos de A8 (exportación a Power BI)

| ID | Sev. | Hallazgo | Evidencia | Estado |
|---|---|---|---|---|
| H-71 | 🟠 | Dos medidas DAX de la guía no daban los KPIs de la app: la mora sumaba todos los días y «pagos a tiempo» contaba las pagadas tarde sobre todas las cuotas. | `docs/POWERBI.md` §4 (versión anterior) | ✅ **Corregido**: fecha de corte; DAX = app hasta la cuarta decimal |
| H-72 | 🟡 | Faltaba `fecha_pago` en `fact_cuotas` («Pago tras recordatorio» no se podía calcular) y medidas para 4 de los 9 KPIs. | `lib/export/estrella.ts` | ✅ **Corregido**: columna nueva y medidas de los 9 KPIs |
| H-73 | 🟡 | Tres definiciones distintas de «coincidencia ML vs IA» (analista, admin y ZIP). | `lib/kpis-panel.ts`, `app/admin/page.tsx`, exportador | ✅ **Corregido**: `coincidenciaPorSolicitud()` única |
| H-74 | 🟡 | La guía pedía un orden imposible (`nombre_mes` por `orden`), no usaba carpeta + parámetro como el C2 y le faltaban las páginas nuevas. | `docs/POWERBI.md` | ✅ **Corregido**: guía reescrita |
| H-75 | 🔵 | El exportador buscaba préstamo y billetera recorriendo toda la tabla por cada fila. | `lib/export/estrella.ts` | ✅ **Corregido**: mapas; 0,7 s con la cartera real |

### Hallazgos de A9 (experiencia de uso, accesibilidad y rendimiento)

| ID | Sev. | Hallazgo | Evidencia | Estado |
|---|---|---|---|---|
| H-76 | 🟠 | «Cartera y cobranza» mandaba toda la cartera: 3 378 cuotas, 821 alertas y las fichas completas de 500 clientes (7,07 MB, 5,1 s, 58 664 nodos). | `app/analista/cartera/page.tsx` (A8), 500 clientes | ✅ **Corregido**: paginación y filtros en el servidor (50 / 25), lista liviana + 1 ficha; 244 KB y 68 ms en producción |
| H-77 | 🟠 | «Solicitudes» mandaba las 714 tarjetas con todos sus factores (5,8 MB, 2,2 s). | `app/analista/solicitudes/page.tsx` (A8) | ✅ **Corregido**: 20 por página en el servidor, 3 + 3 factores; 186 KB y 50 ms |
| H-78 | 🟡 | Desborde horizontal a 375 px en 4 pantallas (23 a 242 px). | Recorrido automático: `/`, `/cliente/billetera`, `/admin`, `/analista/cartera` | ✅ **Corregido**: `min-w-0` en `Tarjeta` y `grid-cols-1`; 0 desbordes en 40 vistas |
| H-79 | 🟡 | Contraste < 4,5:1: coral sobre fondos teñidos (3,9–4,3), ejes del gráfico (3,1) y rojo de texto (2,5). | Recorrido automático y `components/grafico-mora.tsx` | ✅ **Corregido**: `--rs-coral-claro` solo para texto (≥ 5:1); el coral del plan se conserva en rellenos |
| H-80 | 🟡 | Letra de 11–11,5 px en los encabezados de todas las tablas, en las fuentes del inicio y en los ejes. | `app/globals.css`, `app/page.tsx` | ✅ **Corregido**: mínimo 12 px |
| H-81 | 🟡 | Sin pantallas de carga ni de error; la 404 y el error del servidor en inglés con fondo blanco; botones de decisión sin texto de carga. | `curl /no-existe` → «This page could not be found.» | ✅ **Corregido**: `loading.tsx` por rol, `error.tsx`, `global-error.tsx`, `not-found.tsx` en español |
| H-82 | 🟡 | La primera visita del día mostraba datos de ayer sin avisar ni actualizarse al terminar la puesta al día. | Diseños de rol con `after()` | ✅ **Corregido**: aviso con progreso y recarga automática; probado con la base atrasada 20 días |
| H-83 | 🔵 | Buscadores y chat de IA sin nombre accesible; casillas de 16 px. | Recorrido automático | ✅ **Corregido**: `aria-label` y casillas de 20 px |
| H-84 | 🔵 | Dos `h1` en las páginas de rol y ninguno en login y registro. | Recorrido automático | ✅ **Corregido**: un `h1` por página |
| H-85 | 🔵 | Gráfico de mora con grises, ámbar y azul fuera del estilo C2 y sin texto alternativo. | `components/grafico-mora.tsx` | ✅ **Corregido**: paleta C2 y `role="img"` con descripción |
| H-86 | 🟡 | Con la instancia fría, las lecturas simultáneas descargaban la base completa varias veces. | `lib/db/store.ts` `leerBase()` | ✅ **Corregido**: una sola descarga compartida (prueba con Supabase falso) |

### Hallazgos de A10 (preparación del despliegue)

| ID | Sev. | Hallazgo | Evidencia | Estado |
|---|---|---|---|---|
| H-88 | 🔵 | Las rutas pesadas (generar, reentrenar, exportar, puesta al día) no declaraban su duración máxima. | `app/api/**/route.ts` | ✅ **Corregido**: `maxDuration = 300` (máximo Hobby); bloqueo 280 s y presupuestos 45/240 s caben |
| H-89 | 🟡 | El ZIP de Power BI se respondía completo en memoria; Vercel corta a 4,5 MB y el ZIP pesa ≈ 6 KB por cliente (fallaría cerca de 730 clientes). | Export real: 1,84 MB con 300 clientes | ✅ **Corregido**: descarga por partes (`lib/export/respuesta.ts`) |
| H-90 | 🟡 | Supabase Free se pausa tras 7 días sin uso y el primer visitante del día espera la puesta al día. | Documentación de Supabase y Vercel | ✅ **Corregido** (decisión del dueño): cron diario protegido con `CRON_SECRET` a las 00:05 de Lima |
| H-91 | 🔵 | Guía de despliegue desactualizada (`gh`, bloqueo «por proceso», `AUTH_SECRET` obligatoria en Vercel, `ZONA_HORARIA` sin uso; sin región, cron ni límites de Hobby). | `docs/DESPLEGAMIENTO.md` (versión anterior) | ✅ **Corregido**: guía reescrita; `.env.example` y `ARQUITECTURA.md` al día |
| — | ➖ | Asesor de Supabase: `control_concurrencia` con RLS y sin políticas; protección de contraseñas filtradas apagada. | `get_advisors` (security) | **Aceptado**: tabla solo del servidor (intencional); la protección es «Pro Plan and above» y el proyecto es Free |

### Hallazgos de A11 (producción)

| ID | Sev. | Hallazgo | Evidencia | Estado |
|---|---|---|---|---|
| H-92 | 🔵 | El sitio no tenía ícono (`/favicon.ico` → 404 en la consola). | Recorrido en producción | ✅ **Corregido**: `app/icon.svg` |
| H-93 | 🟡 | Cada escritura obliga a las otras instancias a releer la base completa: 33 lecturas completas en 15 min de pruebas intensas. El plan Free trae 5 GB de egreso al mes. | Registros de Supabase (`query_logs`), 01:20–01:35 UTC | **Aceptado con mitigación**: una demo normal está lejos del tope; revisar Supabase → Usage → Egress antes de la sustentación y no correr pruebas automáticas pesadas en producción. Rediseño (versiones por tabla) propuesto para después del examen |
| H-94 | 🔵 | La CLI creó el proyecto con «Framework: Other» y Node 26. | `vercel project inspect` | ✅ **Corregido**: `vercel.json` framework nextjs; `engines.node` 24.x |
| H-95 | 🔵 | `vercel link` agregó `.env*` a `.gitignore`, que ocultaba `.env.example`. | `git diff .gitignore` | ✅ **Corregido** |

### Hallazgos de A12 (cierre y claves de IA)

| ID | Sev. | Hallazgo | Evidencia | Estado |
|---|---|---|---|---|
| H-96 | 🟡 | La segunda opinión pedía `"probabilidad": 0-1` sin decir de qué; con las claves reales, Gemini devolvió la probabilidad de **pagar** (97,2 %) y la app la mostraba y guardaba como de no pago, al lado del 2,8 % del ML. | Producción, 2026-12-01: solicitud de CLI-000001 | ✅ **Corregido**: el pedido dice «probabilidad de NO pago»; `lib/llm/probabilidad.ts` invierte la que contradice el veredicto al guardar y al leer; etiqueta «Prob. de no pago»; `tests/ia-robustez.test.ts` (2 casos). Verificado en producción |
| H-97 | 🔵 | `tests/generador.test.ts` dependía del día del reloj: genera la cartera hasta «hoy» y, con 150 clientes, la mora de un día varía mucho (30/11: 6,0 % · 01/12: 2,5 % · 02/12: 0,0 % · 03/12: 5,9 %). El 2026-12-02 falló sin que cambiara el código (también en `main`). | Diagnóstico con el reloj simulado en 7 fechas | ✅ **Corregido**: la prueba usa un «hoy» fijo (2026-11-30, fecha de A4). En producción no pasa: la cartera avanza con la puesta al día y no se regenera (mora real de la base: 3,22 %) |

## Decisiones del dueño (2026-11-29)

1. **Capa de datos (H-01 a H-04):** se **ajusta el SQL al código** (IDs de texto, columnas faltantes) y se corrige la lectura paginada y el bloqueo en la base. Se mantiene Vercel + Supabase.
2. **Supabase:** proyecto **nuevo** `riesgoscore-huancayo` (ref `cvtitrvsjcbnnksowmpe`, región `sa-east-1` São Paulo, plan Free, costo $0), creado por el auditor con el conector. Migraciones `0001`–`0003` aplicadas. Claves en `.env.local` y `.env.supabase.local` (ambos ignorados por Git). Se usan las claves nuevas `sb_publishable_…` / `sb_secret_…`, porque las `anon`/`service_role` antiguas dejan de funcionar a fines de 2026.
3. **Pull requests:** GitHub CLI instalado (v2.106.0) y sesión iniciada por el dueño.
4. **Python para A3:** entorno `.venv` con scikit-learn 1.9.1, pandas 3.1.1 y numpy 2.5.5 (misma versión de scikit-learn que usó el constructor).
5. **Generador (H-28):** castigo a los **120 días** de atraso (S-21) y **75 %** de clientes con préstamo en curso hoy (S-22). El auditor ajustó π' por defecto a 0,15 (S-16), como prevé el plan 5.2.4, para que la mora simulada quede cerca de la real.
6. **Acceso del docente (H-32):** botones de acceso de un clic para los 3 roles demo.
7. **Renovaciones en la puesta al día (H-45, 2026-11-30):** se agregan (S-27) para que la mora simulada no se dispare con el paso de los días. Amplía el punto 8 del plan.
8. **Cartera de Supabase (2026-11-30):** se reemplaza por una generada con el generador corregido de A4 (el dueño ejecuta `reiniciar_cartera.sql`).
9. **IA generativa (2026-11-30):** por ahora **sin claves**; la app funciona con el ML y el aviso, y los scripts de evaluación y precálculo quedan listos.

## Datos en la base real (proyecto `riesgoscore-huancayo`)

- **2026-11-29:** el dueño borró la cartera vieja (generador anterior, 51 clientes) y el cliente de prueba `auditoria.a1.…` ejecutando en el panel `supabase/scripts/reiniciar_cartera.sql`. El conector rechazó el SQL destructivo, así que no lo ejecutó el auditor.
- **2026-11-30 (A4):** el dueño volvió a ejecutar `reiniciar_cartera.sql` y el auditor generó la cartera con el generador corregido (H-44 a H-54, S-26 y S-27).
- **Cartera vigente:** 300 clientes, semilla 40129, π' 0,15 (`tests/auditoria/generar_cartera_supabase.test.ts`): 416 préstamos, 20 082 cuotas y 26 323 movimientos. Mora de hoy **3,51 %**: la app y la consulta SQL independiente de `docs/KPIS.md` coinciden exactamente (3,5051 %; saldo vigente S/ 1 538 652,69). Verificación por SQL: 0 billeteras descuadradas, 0 saldos negativos, 0 solicitudes sin factores, 0 ingresos sobre S/ 12 000, 0 pagos antes del vencimiento, 0 buenos pagadores en mora; monto medio S/ 10 074. La base mide 46 MB: incluye el espacio de las filas borradas, que Postgres reutiliza pero no devuelve.
- Cuentas demo: `cliente@`, `analista@` y `admin@demo.local` (contraseña en `DEMO_PASSWORD`, fuera del repo).
