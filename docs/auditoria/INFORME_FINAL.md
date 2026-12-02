# Informe final de auditoría · RiesgoScore Huancayo

> **Prototipo académico · Universidad Continental · Inteligencia de Negocios (NRC 40129) · Examen final 2026-2.**
> Clientes y movimientos **simulados**. No es un canal oficial de Caja Huancayo.

- **Fecha de cierre:** 2026-12-01 (America/Lima).
- **Versión publicada:** https://riesgoscore-huancayo.vercel.app (Vercel, región São Paulo, con Supabase).
- **Repositorio:** https://github.com/JoshuaJBLX/Analisis_Predictivo_Caja_Huancayo (rama `main`).
- **Plan seguido:** `PLAN_AUDITORIA.md`, prompts A0–A12. Una rama y una PR por prompt, unidas en `main`.
- **Detalle de cada hallazgo:** `docs/auditoria/ESTADO.md` y los informes `00_inventario.md` … `11_produccion.md`.

---

## 1. Estado del sistema en una página

| Aspecto | Estado |
|---|---|
| **Funciona en producción** | ✅ Los 3 roles (cliente, analista, admin) recorridos de punta a punta en la URL pública, en celular y en computadora (A11) |
| **Modelo oficial (C2)** | ✅ Regresión logística reproducida en TypeScript **idéntica** a Python en los 1 000 casos (prueba *golden*). Cifras oficiales intactas: AUC CV 0,804 ± 0,037, AUC prueba 0,731, umbral 0,15, matriz 107/103/18/72 |
| **Datos honestos** | ✅ Cada cifra real tiene fuente (`docs/FUENTES.md`) y cada supuesto está rotulado (S-01 a S-27 en `docs/SUPUESTOS.md`). La página `/fuentes` separa real, derivado, supuesto y simulado |
| **Seguridad** | ✅ RLS en las 17 tablas (probada con los 3 roles y con un usuario anónimo), rutas protegidas por rol, topes diarios, ninguna clave en el navegador ni en el repositorio |
| **Power BI** | ✅ El ZIP en constelación (5 hechos, 8 dimensiones) se valida con un script. Las medidas DAX dan **exactamente** los KPIs de la app |
| **Rendimiento** | ✅ Con 500 clientes, cada página se arma en 21–68 ms y pesa ≤ 244 KB (≤ 29 KB comprimida). Antes, «Cartera y cobranza» pesaba 7 MB |
| **Accesibilidad** | ✅ Contraste WCAG AA, letra ≥ 12 px y 0 desbordes a 375 px en 40 vistas |
| **IA generativa** | ✅ Funciona en producción con las claves del dueño (cargadas el 2026-12-01). OpenRouter → Gemini de respaldo, caché, cupo y modo demo. Probado: «Probar conexión IA» y segunda opinión con «¿Coincide con ML? sí». Los modelos gratuitos de OpenRouter estaban saturados (429) y respondió Gemini, como está diseñado. Evaluada el 2026-12-02 con 60 casos reales de prueba: **la logística gana** (AUC 0,820 contra 0,667; recall 89 % contra 44 %; costo 29 contra 61), lo que justifica que la IA sea segunda opinión. Hay 9 opiniones guardadas para el modo demo |
| **Pruebas** | ✅ `npm test`: **28 archivos y 171 pruebas** en verde; 10 archivos más se activan aparte (Supabase real, rutas por HTTP, mediciones). Lint, tipos y build sin errores |

## 2. Qué se corrigió

**95 hallazgos** registrados (H-01 a H-96; el número H-87 no se usó):

| Severidad | Total | Corregidos | Aceptados con justificación |
|---|---:|---:|---:|
| 🔴 Crítico | 7 | **7** | 0 |
| 🟠 Alto | 18 | **18** | 0 |
| 🟡 Medio | 44 | 41 | 3 (H-15, H-55, H-93) |
| 🔵 Bajo | 26 | 23 | 3 (H-13, H-25, H-42) |

**Los más importantes, en simple:**

1. **Fórmulas y datos (A1, A3, A4, A7):**
   - la mora simulada se calculaba con otra fórmula que la del plan;
   - el generador creaba clientes incoherentes con su perfil;
   - la calibración usaba otro supuesto que el documentado;
   - había cifras sin fuente.

   Todo se corrigió sin tocar las métricas oficiales del C2.
2. **Seguridad (A5):** se probó la RLS en la base real, se cerraron rutas que no verificaban el rol, se pusieron topes diarios y se validan las entradas en el servidor.
3. **IA generativa (A6):** los modelos configurados ya no existían. Ahora tiene modelos vigentes, respaldo OpenRouter → Gemini, caché, contador de cupo y modo demo con opiniones guardadas.
4. **Power BI (A8):** dos medidas DAX de la guía daban otra cifra que la app; ahora coinciden hasta la cuarta decimal con el Supabase real.
5. **Experiencia de uso (A9):** tablas paginadas en el servidor, contraste, letra, mensajes de error en español y aviso de «poniendo la cartera al día».
6. **Despliegue (A10–A11):**
   - región São Paulo junto a la base y tarea diaria que mantiene activa la base;
   - ZIP enviado por partes para no chocar con el tope de 4,5 MB de Vercel;
   - publicación verificada en producción.

## 3. Limitaciones honestas

1. **Los datos de entrenamiento no son de la Caja.** El modelo se entrenó con 1 000 créditos de un banco alemán de 1973–75 (UCI South German Credit), con 30 % de malos pagadores. Sirve para **ordenar** el riesgo, no para estimar la mora real de Caja Huancayo.
2. **La cartera de la app es simulada.** Clientes, movimientos y pagos se generan con semilla. La «mora simulada» (S-19) **no** es comparable con el 4,44 % real de la SBS.
3. **Gradient Boosting fue mejor en la prueba** (AUC 0,750 contra 0,731; costo 181 contra 193). La logística se eligió por la validación cruzada (0,804 contra 0,787), fijada antes de mirar la prueba, y la diferencia está dentro de la variación normal (± 0,037). Ver `docs/MODELOS.md` §5.
4. **La IA generativa es más permisiva que el modelo** (evaluación del 2026-12-02, `docs/MODELOS.md` §8.3). Con 60 casos de prueba detecta 44 % de los malos pagadores contra 89 % de la logística. Por eso es solo una segunda opinión. Los modelos gratuitos de OpenRouter se saturan seguido; Gemini responde de respaldo y 9 opiniones quedan guardadas por si falla el día de la sustentación.
5. **Costo de datos de la base** (H-93): cada escritura obliga a otras instancias a releer la base completa. Una demo normal está lejos del tope gratuito de 5 GB al mes de Supabase, pero no conviene hacer pruebas automáticas pesadas en producción.
6. **Plan gratuito:**
   - Supabase Free se pausa tras 7 días sin uso; lo evita la tarea diaria;
   - la primera visita tras un rato sin uso tarda 5–9 s mientras el servidor se enciende;
   - Vercel Hobby permite una tarea por día y 300 s por función.
7. **Progreso del generador por lotes** (H-37): la corrida es una sola operación para que una semilla produzca exactamente una cartera reproducible. Se muestra «Generando…» y 50 clientes tardan < 10 s en producción.

## 4. Matriz «Rúbrica → evidencia»

Rúbrica del examen: 5 criterios × 4 puntos. «Excelente» pide lo que dice la segunda columna.

| Criterio | «Excelente» exige | Evidencia en la app | Evidencia en `docs/` y código | Evidencia en Power BI |
|---|---|---|---|---|
| **1. Problema** | Problemática estratégica, cuantificada, objetivos alineados | Portada `/`: cifras reales de la Caja con fuente (colocaciones 2021–2025, mora 4,44 %); `/fuentes` | `docs/FUENTES.md` (fuentes SMV, PCR, SBS, BCRP); `config/parametros.json` (cada valor con `origen`); C2: `00_PARA_SUBIR/C2_CajaHuancayo_Presentacion.pdf` | Página «Contexto» del dashboard del C2 (`00_PARA_SUBIR/C2_CajaHuancayo_Dashboard.pbix`) |
| **2. Modelo de datos** | Modelo dimensional sólido y escalable, arquitectura OLTP/OLAP clara, ETL riguroso con calidad | OLTP = base de la app (Supabase, 17 tablas con RLS); OLAP = `/admin/exportar` (ZIP en constelación) | `docs/ARQUITECTURA.md`; `supabase/migrations/`; `lib/export/estrella.ts`; `docs/POWERBI.md` (Power Query, relaciones); `tests/export-validacion.test.ts` (claves, integridad referencial, formato) | 5 hechos + 8 dimensiones, relaciones 1:\* en una dirección, `dim_fecha` continua |
| **3. KPIs** | KPIs con fórmula y meta, dashboards interactivos, storytelling para decidir | `/analista`: 9 KPIs del plan con fórmula, línea base, meta y ✓/✗; gráfico de mora mensual; `/admin` | `docs/KPIS.md` (fórmula, meta, consulta SQL de verificación); `lib/kpis-panel.ts` | Medidas DAX de los 9 KPIs (`docs/POWERBI.md` §4), iguales a la app (A8). Páginas: KPIs y metas, Cartera en el tiempo, Alertas y recordatorios, ML vs IA |
| **4. IA aplicada** | IA funcional, integrada y validada; resultados traducidos en decisiones sobre los KPIs | Banda y probabilidad al solicitar (`/cliente/solicitar`); bandeja del analista con factores que suben y bajan; alertas de cobranza ordenadas por riesgo → recordatorios (KPI «Cuotas en riesgo atendidas»); K-Means por segmento; segunda opinión de IA; reentrenamiento en `/admin/modelos` | `docs/MODELOS.md` §1–§8; `lib/ml/`; `tests/golden.test.ts` (TS = Python en 1 000 casos); `tests/explicacion.test.ts`; `lib/alertas.ts` + S-24 | Página «ML vs IA generativa»; `fact_solicitudes` con banda, probabilidad y `coincide_llm` |
| **5. Algoritmo** | Justifica la selección frente a alternativas, variables, entrenamiento, hiperparámetros, métricas y limitaciones | `/admin/modelos`: métricas oficiales, comparación de 4 algoritmos y reentrenamiento con comparación lado a lado | `docs/MODELOS.md` §2 (18 variables y exclusiones éticas), §3.2 (hiperparámetros), §5 (comparación y por qué logística), §5.2–5.3 (C, `class_weight`, umbral por costo), §6 (limitaciones); notebook `02_Colab/C2_CajaHuancayo_RiesgoCrediticio.ipynb` | Página «Modelo de riesgo» del dashboard del C2 (matriz, bandas) |

## 5. Pruebas que respaldan este informe

| Qué se prueba | Archivo |
|---|---|
| Logística en TypeScript = Python en los 1 000 casos | `tests/golden.test.ts` |
| Explicaciones que suman exactamente el logit | `tests/explicacion.test.ts` |
| Entrenador en TypeScript = scikit-learn (misma matriz 107/103/18/72) | `tests/entrenar.test.ts` |
| Generador coherente y puesta al día | `tests/generador.test.ts`, `tests/simulacion.test.ts`, `tests/cartera.test.ts` |
| Fórmula de mora y KPIs | `tests/kpis*.test.ts`, `tests/alertas.test.ts` |
| Seguridad: roles, entradas y topes | `tests/ia-seguridad.test.ts`; con servidor: `tests/auditoria/rutas_roles.test.ts`; con Supabase: `tests/rls.integracion.test.ts` |
| Fuentes y supuestos | `tests/datos-fuentes.test.ts` |
| Power BI: formato, claves y DAX = app | `tests/export-validacion.test.ts` |
| Paginación, accesibilidad y lecturas compartidas | `tests/ux-paginacion.test.ts`, `tests/ux-accesibilidad.test.ts`, `tests/store-lectura-compartida.test.ts` |
| Despliegue: variables, región, cron, ZIP por partes, hora de Lima | `tests/despliegue.test.ts` |
| Panel de administración | `tests/admin-panel.test.ts` |

## 6. Entregables de software para el grupo

| Entregable | Dónde está |
|---|---|
| **Aplicación publicada** | https://riesgoscore-huancayo.vercel.app (acceso demo de un clic en `/login`) |
| **Repositorio (código fuente / flujo de la IA)** | https://github.com/JoshuaJBLX/Analisis_Predictivo_Caja_Huancayo, rama `main` |
| **Notebook del modelo (C2)** | `02_Colab/C2_CajaHuancayo_RiesgoCrediticio.ipynb` (copia en `00_PARA_SUBIR/`) |
| **Dataset original** | `01_Datos/SouthGermanCredit.asc` y `codetable.txt` (UCI, CC BY 4.0) |
| **Artefactos del modelo** | `ml/artifacts/` (`logistica.json`, `kmeans.json`, `metricas_oficiales.json`, `perfiles_uci.json`) y `ml/golden/golden_predicciones.csv` |
| **ZIP para Power BI** | Desde la app: Admin → Exportar. Copia de contingencia en `contingencia/` (fuera de Git; se regenera con `tests/auditoria/contingencia.test.ts`) |
| **Dashboard Power BI del C2** | `00_PARA_SUBIR/C2_CajaHuancayo_Dashboard.pbix` y el proyecto `03_PowerBI/` |
| **Diagrama del modelo de datos** | `04_Documentacion/capturas/modelo_estrella.jpg` (C2); modelo de la app en `docs/POWERBI.md` §2 |
| **Documentación** | `README.md`; en `docs/`: `GUIA_DOCENTE.md`, `ARQUITECTURA.md`, `MODELOS.md`, `KPIS.md`, `POWERBI.md`, `FUENTES.md`, `SUPUESTOS.md`, `RLS_PRUEBAS.md`, `DESPLEGAMIENTO.md` y `PREGUNTAS_DOCENTE.md` |
| **Auditoría** | `docs/auditoria/` (este informe, `ESTADO.md` y los 12 informes por etapa) |
| **Capturas de contingencia** | `contingencia/capturas/` (40 capturas de la versión publicada, fuera de Git) |

El informe técnico en Google Docs y la presentación se preparan después con estos insumos.

## 7. Qué hacer antes de la sustentación

1. **El día anterior,** entrar con los 3 roles en la URL pública y revisar en Vercel → Cron Jobs que la tarea corrió esa madrugada.
2. **En Supabase:**
   - mirar Usage → Egress (tope de 5 GB al mes);
   - confirmar que el proyecto no esté pausado.
3. **Confirmar con el docente** que la versión pública está autorizada (`docs/GUIA_DOCENTE.md` §7).
4. **Opcional:** conseguir una clave gratuita de OpenRouter o Gemini y correr la evaluación y las opiniones guardadas (`docs/DESPLEGAMIENTO.md` §6). Así el criterio 4 queda con números del LLM.
5. **Llevar un respaldo** del ZIP, las capturas y el `.pbix` en una USB o en Drive.
