# PLAN MAESTRO DE CONSTRUCCIÓN · Sistema "RiesgoScore Huancayo"
### Examen Final · Inteligencia de Negocios (NRC 40129) · Universidad Continental · 2026-2

> **Para quién es este archivo:** para el agente de IA que va a construir el software (Claude Code u Open Code).
> **Cómo se usa:** el humano copia **un prompt por vez** (sección 9: Prompt 0, 1, 2…), espera a que el agente termine, revisa los "criterios de aceptación" y recién pasa al siguiente. Las secciones 1 a 8 son el **contexto completo**: el agente debe leerlas antes de cada fase.
> **Archivo hermano:** `PLAN_AUDITORIA.md` (prompts para que **otro** agente audite, corrija y deje todo listo para desplegar).
> **Nombre de trabajo del sistema:** "RiesgoScore Huancayo" (se puede cambiar). **No** usar el logo ni el nombre comercial como si fuera un canal oficial.

---

## 1. Contexto del proyecto (léelo completo)

### 1.1 Curso, entrega y evaluación
- Curso: **Inteligencia de Negocios (ASUC00490), NRC 40129**. Docente: Mg. Max Alonzo Huamán. Trabajo **grupal**.
- Entrega y sustentación: **sábado siguiente al 28-nov-2026** (5-dic-2026; el grupo lo confirma). La sustentación dura **10–12 min**, con participación equitativa y luego preguntas técnicas y de negocio.
- **El docente abrirá el sistema desplegado en la web y lo probará él mismo.** Tiene que funcionar al 100 %, sin errores, sin pantallas vacías y sin depender de que alguien lo "despierte".
- Consigna, 5 puntos:
  1. Problema de negocio.
  2. Modelo de datos (estrella/copo o Data Lake + ETL).
  3. KPIs y dashboards.
  4. **Solución de IA aplicada**: funcional, integrada y con valor de negocio.
  5. **Explicación del algoritmo**: fundamentación frente a alternativas, variables, entrenamiento, hiperparámetros, métricas y limitaciones.
- Entregables: informe + presentación + diagrama del modelo de datos + dashboard + **código fuente / flujo de la IA**.
- **Rúbrica**: 5 criterios × 4 pts = 20. Para "Excelente" pide:

| Criterio | "Excelente" exige |
|---|---|
| 1 Problema | Problemática estratégica, **cuantificada**, objetivos alineados |
| 2 Modelo de datos | Modelo dimensional sólido y escalable, **arquitectura OLTP/OLAP clara**, ETL riguroso con calidad de datos |
| 3 KPIs | KPIs con **fórmula y meta**, dashboards interactivos, storytelling orientado a decisiones |
| 4 IA aplicada | IA **funcional, integrada y validada**, resultados traducidos en **decisiones y planes de acción sobre los KPIs** |
| 5 Algoritmo | **Justifica la selección frente a alternativas**, variables, entrenamiento, **hiperparámetros**, interpreta métricas y limitaciones |

- Según el docente, el grupo ya cubre los puntos 1–3 (con el trabajo del Consolidado 2). **Este sistema resuelve los puntos 4 y 5** y además refuerza el 2, porque la base de la app es el **OLTP** y la exportación en estrella es el **OLAP**.

### 1.2 Lo que YA existe (Consolidado 2, no se rehace)
Carpeta del grupo (en la laptop de Italo): `…\Semana 13 (09-15 nov)\Material\C2_CajaHuancayo\`, con:
- **Notebook Colab** `C2_CajaHuancayo_RiesgoCrediticio.ipynb`, ejecutado. Contiene:
  - carga del dataset **South German Credit (UCI, id 522, DOI 10.24432/C5X89F, CC BY 4.0, Grömping 2019)**: 1 000 créditos de 1973–75 en marcos alemanes (DM), 700 buenos y 300 malos;
  - decodificación con un `DICCIONARIO` de 15 variables categóricas a etiquetas en español;
  - 11 controles de calidad;
  - categorías raras (< 30) agrupadas;
  - exclusión ética de `famges` (sexo/estado civil) y `gastarb` (trabajador extranjero);
  - 5 técnicas de análisis.
- **Modelo 1 · Regresión logística** (scikit-learn):
  - Estructura: `Pipeline(ColumnTransformer[OneHotEncoder(handle_unknown='ignore') en 15 categóricas, StandardScaler en 3 numéricas: plazo_meses, monto_dm, edad], LogisticRegression(max_iter=3000))`.
  - Split 70/30 estratificado, `random_state=40129`; validación cruzada `StratifiedKFold(5, shuffle=True, random_state=40129)`.
  - **Umbral de negocio 0,15**, elegido con costo FN=5 y FP=1 usando `cross_val_predict` **solo en entrenamiento**.
  - Resultados: **AUC CV 0,804 ± 0,037 · AUC prueba 0,731**.
  - Con umbral 0,15: recall 80,0 % · precisión 41,1 % · exactitud 59,7 % · matriz VN/FP/FN/VP = 107/103/18/72 · costo 193.
  - Con umbral 0,50: recall 48,9 % · costo 270. Aprobar a todos cuesta 450, así que el ahorro es **57 %**.
  - **Bandas:** Bajo < 0,15 (415 créditos, 10,8 % de no pago real) · Medio 0,15–0,50 (332; 31,0 %) · Alto ≥ 0,50 (253; 60,1 %).
  - Odds ratio principales: "Sin cuenta corriente" 2,75 · "Todos los créditos de este banco pagados" 0,36.
- **Modelo 2 · K-Means**: variables plazo, **log(monto)** y edad estandarizadas; `n_init=10`, `random_state=40129`; **k = 3** (codo + silueta 0,349). Segmentos:

| Segmento | Créditos | No pago |
|---|---|---|
| S1 · Créditos grandes y largos | 287 | 40 % |
| S2 · Jóvenes con créditos pequeños | 516 | 28 % |
| S3 · Adultos con créditos pequeños | 197 | 20 % |

- **Power BI** `C2_CajaHuancayo_Dashboard.pbix`:
  - estrella `fact_creditos` + `dim_banda`, `dim_segmento`, `dim_estado_cuenta`, `dim_historial`, `dim_ahorro`;
  - unas 30 medidas DAX;
  - 5 páginas (Contexto, Perfil, Modelo, K-Means, Decisiones);
  - tema rojo `#C8102E`, azul marino `#1F3A5F`, dorado `#C9A227`;
  - lee 16 CSV mediante el parámetro `RutaDatos`.
- **Presentación Canva** de 13 láminas: oscura y tecnológica, fondo `#0A1424`, acentos rojo `#FF4D5E`, azul `#5AA9FF`, dorado `#F2C14E`, verde `#3DDC97`.
- Documentación: `DOCUMENTACION.md`, un guion y un PDF técnico.

### 1.3 Datos REALES de contexto (solo estos se presentan como reales)

| Dato | Valor | Fuente |
|---|---|---|
| Colocaciones 2021–2025 (S/ MM) | 6 004 · 7 210 · 7 960 · 8 644 · **9 393** | Caja Huancayo, *Memoria Anual 2025*, pp. 36–45 |
| Deudores 2021–2025 | 457 946 · 556 135 · 611 438 · 619 072 · **665 064** | Memoria Anual 2025 |
| Utilidad neta 2021–2025 (S/ MM) | 52,2 · 85,2 · 66,0 · 124,7 · **278,4** | Memoria Anual 2025 |
| Ratio de mora (dic) 2021–2025 | 3,09 % · 3,45 % · 3,85 % · 4,63 % · **3,79 %** | Memoria Anual 2025, p. 45 |
| Mora jun-2026 | **4,44 %** | PCR, informe de clasificación al 30-jun-2026, p. 8 |
| 11 CMAC, nov-25 (colocaciones y mora) | Huancayo S/ 9 262 MM, mora 4,21 % (la más baja) | SBS, citada en la Memoria 2025 |
| Ticket promedio por deudor (derivado) | ≈ S/ 14 124 (9 393 MM ÷ 665 064) | Cálculo propio con la Memoria |
| Meta de mora | **≤ 4,0 %** | **Propuesta del grupo** (no es de la Caja) |

**Parámetros que se quieren usar pero que AÚN NO ESTÁN VERIFICADOS.** El agente debe verificarlos en la fuente original en la Fase 1; si no se pueden verificar, se tratan como **supuestos** y van a `docs/SUPUESTOS.md`:
- Estructura de cartera 2025 por tipo de crédito ("Pequeña empresa 63,76 %, Consumo 19,97 %, Microempresa 11,13 %", según una propuesta previa).
- Rangos de TEA por producto (tarifario de tasas activas de Caja Huancayo o tabla de tasas promedio por tipo de crédito y por CMAC de la SBS).
- Requisitos de productos (ingreso mínimo, plazos máximos), número de oficinas y ahorros del público.

Fuentes a revisar:
- Memoria Anual 2025 (SMV): https://www.smv.gob.pe/ConsultasP8/temp/Memoria%20Anual%202025%20.pdf
- SBS, tasas activas por tipo de crédito, Cajas Municipales: https://www.sbs.gob.pe/app/pp/EstadisticasSAEEPortal/Paginas/TIActivaTipoCreditoEmpresa.aspx?tip=C
- Web de productos de Caja Huancayo: https://www.cajahuancayo.com.pe

### 1.4 La pregunta que hará el docente (y sus respuestas)
- **¿Qué?** Un sistema web "2 en 1" para Caja Huancayo (prototipo académico):
  1. **Motor de datos:** genera a pedido una cartera simulada pero coherente: clientes, billetera con ingresos, egresos y recargas, préstamos, cronogramas y pagos, desde el **1-ene-2025 hasta hoy**, y se pone al día sola.
  2. **Motor de analítica y predicción:** puntúa a cada cliente y solicitud, alerta las cuotas en riesgo y da **dos observaciones**: la estadística/ML (regresión logística + K-Means) y la de un **LLM gratuito** como segunda opinión.
- **¿Cómo?**
  - Los parámetros reales y los perfiles de créditos reales (UCI) alimentan al generador, que escribe en Postgres (**OLTP**).
  - El modelo entrenado y validado en Colab se exporta y corre en el servidor; el LLM opina.
  - Una exportación en **estrella (OLAP)** alimenta Power BI.
  - Todo está desplegado en Vercel + Supabase.
- **¿Para qué?** Para bajar la mora de **4,44 % a ≤ 4,0 %**:
  - aprobando mejor en la **admisión** (detectar el 80 % de los malos pagadores);
  - actuando **antes del vencimiento** en la cobranza preventiva.
- **¿De dónde?**
  - **Real:** contexto y parámetros (Memoria, PCR, SBS, tarifario).
  - **Real:** aprendizaje del modelo (UCI, créditos reales con resultado conocido).
  - **Simulado y etiquetado:** clientes y transacciones, porque la Caja no publica datos de clientes por **secreto bancario**.

### 1.5 Reglas de honestidad (OBLIGATORIAS en todo el sistema y la documentación)
1. **No inventar datos "reales".** Toda cifra real lleva su fuente; todo lo demás es **simulado** o **supuesto** y así se rotula en la interfaz y en `docs/SUPUESTOS.md`.
2. Las **métricas oficiales** del modelo son las de UCI (sección 1.2). Las métricas calculadas sobre datos simulados se muestran **solo** como "prueba de consistencia" y nunca como precisión real.
3. Banner fijo en todas las pantallas: **"Prototipo académico · Universidad Continental · No es un canal oficial de Caja Huancayo · Datos de clientes simulados"**.
4. Nada de datos personales reales: nombres ficticios, DNI ficticio **enmascarado** (`****4821`) y código `CLI-000123`.
5. Si algo de este plan es ambiguo o imposible, el agente **pregunta antes** de suponer.

---

## 2. Decisiones ya tomadas por el grupo (no se discuten; se implementan)

| Tema | Decisión |
|---|---|
| Stack | **Next.js (App Router, TypeScript) + Supabase (Postgres, Auth) + Vercel.** Primero se desarrolla en local (Next.js local apuntando a un proyecto Supabase) y después se despliega |
| Alcance | **3 roles reducido:** Cliente (billetera, solicitar préstamo, pagar cuota, notificaciones), Analista (KPIs, bandeja con score, ficha, alertas, recordatorios, IA), Admin (generador, modelos, exportación, bitácora) |
| Login | **Cuentas demo con contraseña** (cliente, analista, admin) para el docente + **registro** de clientes nuevos (Supabase Auth) |
| Fechas | Cartera simulada **desde 1-ene-2025 hasta hoy**, zona horaria **America/Lima** |
| Avance del tiempo | **Se completa al abrir:** al entrar, el sistema procesa los días que faltan hasta hoy (idempotente, con bloqueo). Sin tareas programadas obligatorias |
| Generador | El admin elige **50–300 clientes** por corrida. **Solo agrega**: nunca borra |
| Productos | **Pequeña empresa, Microempresa, Consumo, Hipotecario** |
| Frecuencias | **Mensual, Quincenal, Semanal, Diaria.** Las combinaciones por producto son supuestos documentados |
| Billetera | **Ingresos mes a mes + egresos mes a mes + recargas del cliente (cajero simulado) + pago de cuotas desde la billetera** |
| Identidad | **Nombres peruanos ficticios + DNI ficticio enmascarado + código** |
| Recordatorios | **Simulados dentro de la app** (notificación + registro) |
| Pico 23–29 nov | **Eliminado** |
| Modelos | **Híbrido de 3 capas** (sección 5) |
| IA generativa | **Segunda opinión por cliente + resumen de cartera + chat del analista.** Proveedor: **OpenRouter (modelos `:free`) como principal y Gemini como respaldo**; si ambos están disponibles, se pueden mostrar las dos opiniones |
| Power BI | Se alimenta con **CSV exportados desde la app** (zip en estrella) |
| Diseño | **Estilo C2:** oscuro tecnológico, colores de la sección 1.2, banner de prototipo académico |
| Informe y PPT | **Fuera de alcance de este plan** (se harán después; el informe será en Google Docs). El agente solo deja la documentación técnica en `docs/` |

---

## 3. Arquitectura

```mermaid
flowchart LR
  subgraph Fuentes
    R1[Memoria 2025 / PCR / SBS\nparámetros reales]
    R2[UCI South German Credit\n1 000 créditos reales]
  end
  subgraph Colab / Python (offline)
    N1[Entrenar + validar\nlogística, K-Means\n+ comparación de algoritmos]
    N2[Exportar artefactos JSON\ncoeficientes, escalador,\ncentroides, perfiles UCI]
  end
  subgraph Next.js en Vercel
    G[Generador + Puesta al día]
    M[Motor ML en TypeScript]
    L[Servicio LLM\nOpenRouter → Gemini]
    UI[UI 3 roles]
    X[Exportador estrella CSV]
  end
  DB[(Supabase Postgres\nOLTP + Auth + RLS)]
  PBI[Power BI Desktop\nOLAP / dashboards]

  R2 --> N1 --> N2 --> M
  R1 --> G
  N2 --> G
  G --> DB
  UI <--> DB
  UI --> M
  M --> DB
  UI --> L
  L --> DB
  DB --> X --> PBI
```

**Principios:**
- La **predicción** se calcula en el servidor de Next.js con los artefactos exportados de Colab: la logística es una suma ponderada más una sigmoide, así que es exacta y no necesita servidor Python.
- Las claves secretas (Supabase `service_role`, OpenRouter, Gemini) **solo** están en variables de entorno del servidor.
- Toda escritura sensible (generar, poner al día, aprobar, reentrenar) pasa por rutas de servidor que verifican el rol.
- Diseñar respetando los **límites del plan gratuito**. Supabase Free: 500 MB de base de datos, 2 proyectos, pausa tras 7 días sin actividad. Para Vercel Hobby, el agente debe **verificar la duración máxima de funciones vigente** y partir los procesos largos en lotes.

**Estructura sugerida del repositorio** (el agente la puede ajustar justificando):
- `app/`: rutas.
  - `(publico)`: login, registro, acerca de y fuentes.
  - `cliente/`, `analista/`, `admin/`.
  - `api/`: generador, puesta al día, ML, LLM, exportación.
- `lib/ml/`: preprocesamiento, predicción, k-means, explicación, reentrenamiento.
- `lib/generador/`: PRNG con semilla, perfiles, préstamos, cronogramas, pagos, billetera.
- `lib/llm/`: proveedores, prompts, validación y caché.
- `lib/db/`.
- `ml/`: notebook(s) y scripts Python, artefactos `artifacts/*.json`, `golden/*.csv`.
- `supabase/migrations/`.
- `docs/`: este plan, ARQUITECTURA, SUPUESTOS, FUENTES, KPIS, MODELOS, GUIA_DOCENTE, POWERBI.
- `tests/`.

---

## 4. Modelo de datos

### 4.1 OLTP (Supabase, tablas transaccionales)
Claves técnicas `uuid` o `bigint`; código visible para humanos; `created_at` en todas las tablas.

| Tabla | Grano | Campos principales |
|---|---|---|
| `perfiles` | 1 por usuario de Auth | user_id, rol (cliente/analista/admin), cliente_id (si es cliente), nombre visible |
| `clientes` | 1 por cliente | codigo, nombres, apellidos, dni_mask, fecha_nacimiento/edad, region (supuesto), fecha_registro, origen (generado/registrado), corrida_id, **15 atributos de perfil con categorías UCI** (sección 5.3), ingreso_mensual_soles, egreso_mensual_soles, segmento, perfil_uci_ref (fila UCI de la que se remuestreó, si aplica) |
| `billeteras` | 1 por cliente | saldo, moneda PEN, actualizado_al |
| `movimientos` | 1 por movimiento | billetera, fecha, tipo (ingreso/egreso/recarga/pago_cuota/desembolso), monto, medio (cajero simulado/transferencia simulada/automático), saldo_resultante, cuota_id (si aplica) |
| `productos` | catálogo | codigo, nombre, tipo SBS, frecuencias permitidas, plazo mín/máx, monto mín/máx, rango TEA, fuente o "supuesto" |
| `solicitudes` | 1 por solicitud | cliente, producto, monto, plazo, frecuencia, cuota estimada, **prob_riesgo_bruta**, **prob_calibrada**, banda, segmento, factores (json), estado (pendiente/aprobada/rechazada/observada), analista, motivo, fechas |
| `prestamos` | 1 por préstamo | cliente, solicitud, producto, monto, TEA, plazo, frecuencia, n_cuotas, fecha_desembolso, estado (vigente/cancelado/en_mora/castigado), score y banda al otorgar, **destino_latente** (pagador/moroso, solo para la simulación y **nunca visible** al analista ni al modelo) |
| `cuotas` | 1 por cuota | préstamo, número, fecha_vencimiento, capital, interés, monto, estado (pendiente/pagada/pagada_tarde/vencida/parcial), fecha_pago, monto_pagado, dias_atraso |
| `recordatorios` | 1 por envío | cuota, analista, fecha, canal (app), mensaje, leído |
| `notificaciones` | 1 por notificación | usuario, tipo, texto, leído |
| `opiniones_ia` | 1 por (cliente o solicitud, proveedor, día) | proveedor, modelo, veredicto (paga/no_paga), prob, confianza, factores, explicación, coincide_con_ml, latencia, error |
| `corridas_generador` | 1 por corrida | admin, n_clientes, semilla, fecha, duración, conteos, estado |
| `estado_sistema` | fila única | ultima_fecha_procesada, bloqueo (lock + timestamp), versión del modelo activo |
| `modelos` | 1 por versión | tipo (oficial_uci / reentrenado_simulado), fecha, métricas (json), coeficientes (json), activo |
| `bitacora` | 1 por acción | usuario, acción, entidad, detalle, fecha |
| `kpi_diario` | 1 por día | fecha, mora simulada, cuotas exigibles, vencidas, pagadas a tiempo, en riesgo, recordatorios, conversión, etc. |

- **RLS (Row Level Security):** el cliente solo ve lo suyo; el analista ve toda la cartera y escribe decisiones y recordatorios; el admin ve todo y ejecuta procesos.
- La columna `destino_latente` solo la lee el servidor.

### 4.2 OLAP (exportación en estrella / constelación para Power BI)
Zip `powerbi_export_YYYYMMDD.zip`, UTF-8, separador coma y punto decimal (como en C2). Esquema **constelación** (varias tablas de hechos que comparten dimensiones):
- **Hechos**:
  - `fact_cuotas` (grano: cuota)
  - `fact_prestamos` (grano: préstamo, con score, banda y segmento al otorgar)
  - `fact_movimientos` (grano: movimiento de billetera)
  - `fact_solicitudes` (grano: solicitud, con decisión, ML vs LLM)
  - `fact_kpi_diario` (grano: día)
- **Dimensiones**:
  - `dim_fecha` (continua del 1-ene-2025 a hoy: año, mes, nombre del mes, trimestre, semana, día de la semana, fin de mes)
  - `dim_cliente` (sin datos sensibles)
  - `dim_producto`, `dim_frecuencia`, `dim_banda` (orden, regla, acción), `dim_segmento` (orden, descripción, estrategia), `dim_estado_cuota`, `dim_region` (supuesto)
- **Reglas**: claves únicas en dimensiones; todas las FK de hechos existen en su dimensión; columnas `orden` para "ordenar por columna"; un `LEEME.txt` en el zip con el diccionario de columnas.

### 4.3 KPIs (fórmula, unidad, línea base y meta)

| KPI | Fórmula | Unidad | Línea base | Meta | Fuente de la línea base |
|---|---|---|---|---|---|
| Ratio de mora (real) | Cartera atrasada / colocaciones | % | 4,44 % (jun-26) | ≤ 4,0 % | PCR (real) |
| Ratio de mora simulado | Saldo de préstamos con alguna cuota > 30 días de atraso / saldo total vigente | % | Primer cálculo del sistema | ≤ 4,0 % | Simulado (definición simplificada; **documentar la diferencia con la norma SBS**) |
| Malos pagadores detectados (recall) | VP / (VP + FN) | % | 48,9 % (umbral 0,50) | ≥ 80 % (umbral 0,15) | UCI prueba (real) |
| Costo de errores | FN × 5 + FP × 1 | puntos | 450 (aprobar a todos) | ≤ 193 | UCI prueba (real) |
| Aprobación ágil | Solicitudes en banda Baja / total | % | 41,5 % | ≥ 40 % | UCI (real) |
| Cuotas en riesgo atendidas | Cuotas en riesgo con recordatorio antes del vencimiento / cuotas en riesgo | % | Primer cálculo | ≥ 90 % | Simulado; meta propuesta por el grupo |
| Pago tras recordatorio | Cuotas pagadas ≤ 3 días después del vencimiento con recordatorio / cuotas con recordatorio | % | Primer cálculo | Monitorear | Simulado |
| Pagos a tiempo | Cuotas pagadas hasta su vencimiento / cuotas exigibles | % | Primer cálculo | Subir mes a mes | Simulado |
| Coincidencia ML vs LLM | Opiniones del LLM que coinciden con la banda del ML / opiniones | % | — | Monitoreo | Sistema |

Las metas marcadas como "propuestas del grupo" se rotulan así en la interfaz y en `docs/KPIS.md`.

---

## 5. Inteligencia artificial: diseño "híbrido de 3 capas"

### 5.1 Capa 1 · Modelo oficial (real, validado)
- Es la regresión logística del C2, **sin cambios en su lógica**: mismos 18 features, mismo preprocesamiento, umbral 0,15 y bandas < 0,15 / 0,15–0,50 / ≥ 0,50. K-Means k = 3 para el segmento.
- En Colab se agrega (nuevo notebook `EF_Modelos_y_Exportacion.ipynb`, que reutiliza el código del C2):
  1. **Comparación de algoritmos** con los mismos datos, split y CV: Regresión logística, Árbol de decisión, Random Forest y Gradient Boosting (XGBoost es opcional si está disponible). Métricas: AUC CV ± desviación, AUC prueba, y recall, precisión, F1 y costo **con el umbral de mínimo costo de cada modelo, elegido solo en entrenamiento**. Esto justifica la elección con números (criterio 5).
  2. **Hiperparámetros**: tabla con los que se usaron (C, penalty, solver, max_iter, class_weight; n_clusters, n_init, init) y una búsqueda pequeña de C y `class_weight` con CV. Si gana otra configuración, el grupo decide; **por defecto se mantiene la del C2** para no cambiar las cifras ya presentadas.
  3. **Desbalance**: explicar y comparar umbral por costo vs `class_weight='balanced'`.
  4. **Exportar artefactos** a `ml/artifacts/`:
     - `logistica.json`: categorías por feature en el orden exacto del OneHotEncoder, media y desviación del escalador, coeficientes, intercepto, umbral y bandas.
     - `kmeans.json`: escalador, centroides, nombres de segmento y orden.
     - `perfiles_uci.json`: las 1 000 filas decodificadas con su `mal_pagador` real, para remuestrear en el generador.
     - `metricas_oficiales.json`.
     - `golden_predicciones.csv`: probabilidad y segmento de Python para los 1 000 créditos, para probar que TypeScript da lo mismo.
- En TypeScript (`lib/ml/`): preprocesamiento + predicción + segmento + **explicación local** (contribución de cada feature = coeficiente × valor transformado, top 5 que suben y top 5 que bajan). **Prueba obligatoria:** la probabilidad de TypeScript coincide con `golden_predicciones.csv` con un error < 1e-6 en los 1 000 casos.

### 5.2 Capa 2 · Generador coherente (simulado, basado en patrones reales)
Remuestreo + traducción + calibración:
1. **Perfil:** cada cliente simulado nace de una fila UCI elegida al azar (con semilla), copiando sus 15 categorías y su edad, con pequeño ruido en la edad. Así las **combinaciones de atributos son reales**, no inventadas. Se guarda `perfil_uci_ref`.
2. **Traducción al Perú:**
   - nombres y DNI ficticios;
   - región (supuesto);
   - producto según la mezcla de cartera (verificada o supuesto);
   - frecuencia permitida por producto;
   - **monto en soles** por **normalización de percentiles**: el percentil del monto UCI (DM) se lleva a una distribución de montos en soles por producto, cuyos parámetros son supuestos documentados, anclados al ticket promedio real ≈ S/ 14 124;
   - plazo dentro de los límites del producto;
   - ingreso y egreso mensual coherentes con el perfil y el producto (supuestos).

   **No se "convierten" DM de 1973 a soles**: se usa la posición relativa.
3. **Score:** el modelo de la Capa 1 calcula `prob_riesgo_bruta`, que se usa para **bandas y decisiones** (igual que en C2).
4. **Calibración a la realidad peruana:** UCI tiene 30 % de malos a propósito; la Caja tiene alrededor de 4–5 % de mora. Para **simular** quién cae en mora se usa una probabilidad calibrada con **corrección de probabilidad a priori**: logit(p') = logit(p) + ln(π'/(1−π')) − ln(π/(1−π)), con π = 0,30 y π' = tasa objetivo. π' se elige para que la mora simulada quede cerca de la real; es un parámetro del admin y va documentado. Se guarda `prob_calibrada`.
5. **Destino latente:** por cada préstamo se sortea (Bernoulli con `prob_calibrada`) si será moroso. Los morosos empiezan a fallar desde una cuota aleatoria. Los pagadores pagan casi siempre a tiempo, con atrasos cortos ocasionales; las probabilidades de atraso corto son supuestos.
6. **Billetera:** ingresos y egresos mensuales, con variación aleatoria y fechas coherentes. Las cuotas se cobran de la billetera el día de vencimiento si el destino es pagar y hay saldo. Si no hay saldo, la cuota queda **vencida** y se registra.
7. **Historial:** clientes con 1 a 3 préstamos desde 2025 (algunos cancelados, otros vigentes, otros en mora). `n_creditos_banco` e `historial_crediticio` deben ser **coherentes** con lo generado. Si el perfil UCI dice "retrasos en el pasado", el cliente tiene al menos un préstamo anterior con atrasos.
8. **Puesta al día:** proceso idempotente que avanza día a día desde `ultima_fecha_procesada` hasta hoy (America/Lima): vence cuotas, cobra, registra pagos y atrasos, actualiza estados de préstamos y `kpi_diario`. Usa bloqueo para que dos visitas simultáneas no lo ejecuten dos veces. Trabaja **en lotes** para respetar el tiempo máximo de las funciones.
9. **Volumen:** controlar el tamaño. Las frecuencias diarias y semanales tienen plazos más cortos (supuesto). El generador estima las filas antes de ejecutar y avisa si se acerca al límite de 500 MB.
10. **Determinismo:** PRNG con semilla (por corrida), así la misma semilla y los mismos parámetros generan exactamente la misma cartera.

### 5.3 Formulario del cliente registrado (mapeo a las 15 categorías UCI)
Un cliente nuevo responde preguntas en lenguaje peruano. Cada respuesta corresponde exactamente a una categoría del `DICCIONARIO` del C2:

| Feature UCI | Pregunta en la app | Opciones (→ categoría UCI) |
|---|---|---|
| estado_cuenta | Situación de tu cuenta de ahorros/corriente | No tengo cuenta → "Sin cuenta corriente" · Saldo negativo/sobregiro → "Saldo negativo (< 0 DM)" · Saldo bajo → "Saldo 0 a 200 DM" · Saldo alto o recibo sueldo en cuenta → "Saldo ≥ 200 DM o sueldo" |
| historial_crediticio | Tu historial de créditos | Tuve retrasos → "Retrasos en el pasado" · Tengo deudas en otras entidades → "Cuenta crítica / créditos en otras entidades" · Nunca tuve o todos pagados → "Sin créditos o todos pagados" · Tengo créditos al día → "Créditos vigentes al día" · Todos mis créditos con esta Caja pagados → "Todos los créditos de este banco pagados" |
| proposito | Destino del préstamo | Las categorías agrupadas del C2. Capital de trabajo y negocio → "Poco frecuentes", porque "Negocio" se agrupó ahí en el C2; **documentar esta limitación** |
| ahorro | Nivel de ahorro | Ninguno · Bajo · Medio · Alto · Muy alto → las 5 categorías UCI en orden |
| antiguedad_empleo | Tiempo en tu trabajo o negocio | Desempleado · < 1 año · 1–4 · 4–7 · ≥ 7 años |
| cuota_sobre_ingreso | **Se calcula:** cuota estimada / ingreso mensual | ≥ 35 % · 25–35 % · 20–25 % · < 20 % |
| otros_deudores | ¿Tendrás codeudor o garante? | Ninguno · Codeudor · Garante |
| anios_residencia | Años en tu domicilio actual | < 1 · 1–4 · 4–7 · ≥ 7 |
| patrimonio | Bienes | Ninguno · Vehículo u otro · Ahorro o seguro de vida · Inmueble |
| otros_planes_pago | Otras deudas a plazos | Con bancos · Con tiendas · Ninguna |
| vivienda | Tu vivienda | Familiar/gratuita · Alquilada · Propia |
| n_creditos_banco | **Se calcula** con los préstamos del cliente en el sistema | 1 · 2 a 3 · 4 o más |
| tipo_empleo | Tipo de trabajo | No calificado · Empleado calificado · Gerente/independiente/alta calificación |
| dependientes | Personas que dependen de ti | 3 o más · 0 a 2 |
| telefono | ¿Teléfono registrado? | Sí · No |

Numéricas:
- **edad:** desde la fecha de nacimiento.
- **plazo_meses:** se convierte desde la frecuencia y el número de cuotas.
- **monto:** se lleva a escala UCI por percentil.

**Excluidos por ética:** sexo, estado civil, nacionalidad. No se preguntan.

### 5.4 Capa 3 · Reentrenamiento con la cartera simulada (prueba de consistencia)
- Botón del admin: "Reentrenar con la cartera actual". Entrena una regresión logística (L2, mismo C que la oficial) **en TypeScript**, con los mismos 18 features y el target "préstamo que llegó a > 30 días de atraso". Usa 70/30 estratificado con semilla.
- Muestra **lado a lado**: métricas oficiales UCI vs métricas del reentrenado, con el texto: *"Prueba de consistencia sobre datos simulados. No mide precisión real. Demuestra que el sistema puede reentrenarse cuando lleguen datos reales de la Caja."*
- El modelo reentrenado **no reemplaza** al oficial salvo que el admin lo active explícitamente. Por defecto, el oficial sigue activo.
- **Prueba obligatoria:** con los 1 000 datos UCI, el entrenamiento en TypeScript da un AUC igual al de scikit-learn ± 0,01.

### 5.5 Alertas de cuotas (cobranza preventiva)
- Lista diaria de cuotas que vencen en ≤ 7 días, con **nivel de riesgo** calculado con una regla transparente y documentada:
  - banda del préstamo;
  - atrasos previos del cliente;
  - cobertura de billetera (saldo / monto de la cuota);
  - días para vencer.
- **No** usa `destino_latente`.
- Acción sugerida por nivel: recordar / llamar / revisar reprogramación.
- Botón **"Enviar recordatorio"**: crea la notificación del cliente y el registro en `recordatorios`. Efecto en la simulación: sube la probabilidad de pago de esa cuota en una cantidad pequeña (supuesto documentado). Así se puede medir el KPI "pago tras recordatorio".

### 5.6 IA generativa (LLM gratuito): "observación 2"
- **Proveedores:** OpenRouter (modelos con sufijo `:free`) como **principal**; Google Gemini (API de AI Studio) como **respaldo**. Con ambas claves, el admin puede activar el **"modo doble"**: dos opiniones LLM + ML.
- El **ID del modelo** va en una variable de entorno: el agente elige uno gratuito vigente al momento de construir y lo documenta.
- **Límites verificados el 28-nov-2026** (el agente vuelve a verificarlos):
  - OpenRouter `:free`: 20 pedidos por minuto y **50 pedidos al día** sin créditos comprados.
  - Gemini free: límites por modelo en AI Studio; **el contenido puede usarse para mejorar los productos de Google** (aceptable porque los datos son simulados).
- **Por los límites:** caché por (cliente o solicitud, proveedor, día), contador de uso visible para el admin y **lotes** (varias evaluaciones por pedido cuando sea posible). Si no hay cupo o hay error, se muestra "IA generativa no disponible" y **el sistema sigue funcionando con el ML**.
- **Funciones:**
  1. **Segunda opinión por cliente o solicitud:** recibe el perfil, el historial resumido y el resultado del ML. Devuelve **JSON validado**: veredicto (paga/no_paga), probabilidad 0–1, confianza (baja/media/alta), 3 factores y una explicación en español de ≤ 80 palabras. Se muestra **"Coincide / No coincide con el modelo ML"**; si no coinciden, aparece "Revisión del analista".
  2. **Resumen de cartera** (analista): manda los KPIs del día y el top de cuotas en riesgo (agregados, sin datos personales) y recibe un informe breve con 3 acciones recomendadas.
  3. **Chat del analista:** el LLM **no escribe SQL**. Elige una **intención de una lista blanca** con parámetros validados ("cuotas que vencen en N días por segmento/banda", "clientes de banda X", "KPI Y en el mes Z", etc.). El servidor ejecuta la consulta segura y el LLM redacta la respuesta con esos datos.
- **Seguridad:** los campos de texto de los clientes (nombres, motivos) se tratan como datos, nunca como instrucciones. Hay un prompt de sistema fijo y la salida se valida con un esquema; si la salida es inválida, se reintenta una vez y después se marca como error.
- **Evaluación del LLM** (para el criterio 5, en Colab o en un script): pasarle los **300 créditos de prueba UCI** en lotes y medir recall, precisión, F1 y exactitud frente a la logística. Esto justifica con números que el modelo principal es la logística y el LLM es el "segundo analista". Si el cupo diario no alcanza, se usa una muestra estratificada declarada.

---

## 6. Pantallas por rol (UI)
Diseño estilo C2:
- fondo oscuro `#0A1424`, acentos `#FF4D5E` / `#5AA9FF` / `#F2C14E` / `#3DDC97`, rojo institucional `#C8102E` para riesgo;
- tipografía legible y tamaños grandes;
- responsive (el docente puede abrirlo en el celular);
- todo en español;
- estados vacíos y de carga cuidados;
- banner de prototipo académico.

**Público:** inicio (qué es, cómo probar, cuentas demo) · login · registro · "Fuentes y supuestos" (tabla real vs simulado).

**Cliente:**
1. Inicio: saldo, próxima cuota con días restantes, últimas notificaciones.
2. Billetera: movimientos con filtros; **cajero simulado** para recargar (teclado numérico, confirmación).
3. Solicitar préstamo:
   - producto, monto, plazo y frecuencia;
   - **cuota estimada** (amortización francesa con la tasa del periodo derivada de la TEA);
   - formulario de perfil de la sección 5.3 (solo la primera vez);
   - envío a la bandeja del analista.
4. Mis préstamos y cronograma: pagar cuota desde la billetera.
5. Notificaciones.

**Analista:**
1. Panel de KPIs (sección 4.3), con gráficos de evolución desde ene-2025.
2. Bandeja de solicitudes:
   - prob ML, banda y segmento;
   - **factores que suben y bajan el riesgo**;
   - segunda opinión LLM y si coincide;
   - aprobar / observar / rechazar con motivo. Al aprobar se crean el préstamo y el cronograma, y se desembolsa a la billetera.
3. Cartera: buscador de clientes con ficha completa (perfil, billetera, préstamos, opiniones).
4. Alertas de cuotas: con recordatorios individuales y masivos.
5. IA: resumen de cartera y chat.

**Admin:**
1. Generador: N de 50 a 300, semilla opcional y parámetros visibles; estimación de filas; progreso por lotes; historial de corridas.
2. Estado del sistema: última fecha procesada, conteos, tamaño aproximado de la base y botón "Poner al día ahora".
3. Modelos: métricas oficiales, comparación de algoritmos (desde los artefactos) y reentrenar (Capa 3).
4. IA generativa: proveedor activo, modo doble, cupo usado hoy y prueba de conexión.
5. Exportar a Power BI (zip).
6. Bitácora.

---

## 7. Calidad, pruebas y documentación (Definition of Done)
- `lint`, `typecheck`, pruebas unitarias y `build` de producción **sin errores**.
- Pruebas mínimas:
  - golden ML (TypeScript = Python);
  - amortización (la suma de capital = monto; la cuota coincide con la fórmula);
  - generador determinista (misma semilla = misma cartera);
  - puesta al día idempotente (correrla dos veces = mismo resultado);
  - coherencia de fechas (ningún pago antes del desembolso; ninguna fecha posterior a hoy);
  - saldos (la suma de movimientos = saldo);
  - RLS (un cliente no puede leer a otro);
  - exportación (claves únicas e integridad referencial).
- `docs/`:
  - `ARQUITECTURA.md` (con el diagrama OLTP→OLAP);
  - `MODELOS.md` (algoritmos, features, hiperparámetros, métricas, limitaciones, comparación);
  - `SUPUESTOS.md` (cada supuesto con su valor y su porqué);
  - `FUENTES.md` (cada dato real con URL y página);
  - `KPIS.md`;
  - `POWERBI.md` (cómo cargar el zip y las páginas nuevas sugeridas, con medidas DAX);
  - `GUIA_DOCENTE.md` (cómo probar el sistema en 5 minutos con las cuentas demo);
  - `README.md` (instalación local y despliegue).
- Commits pequeños con mensajes claros, **en español**, por fase.

---

## 8. Cronograma sugerido (7 días)

| Día | Fases |
|---|---|
| Sáb 28 – Dom 29 nov | Prompt 0 a 3 (entorno, verificación de fuentes, Colab y artefactos, base de datos) |
| Lun 30 nov | Prompt 4 y 5 (motor ML en TypeScript, generador y puesta al día) |
| Mar 1 dic | Prompt 6 y 7 (auth, layout, rol cliente) |
| Mié 2 dic | Prompt 8 y 9 (rol analista, IA generativa) |
| Jue 3 dic | Prompt 10 y 11 (rol admin, exportación Power BI) · **inicia la auditoría** (`PLAN_AUDITORIA.md`) con el otro agente |
| Vie 4 dic | Prompt 12 (pruebas, documentación, **despliegue**) · correcciones de la auditoría |
| Sáb 5 dic | Verificación final en producción · demo |

---

## 9. PROMPTS POR FASE (copiar uno por vez)

> En cada prompt, el agente **primero lee `docs/PLAN_MAESTRO_CONSTRUCCION.md`** (este archivo, copiado al repo en el Prompt 0) y **al final reporta**: qué hizo, cómo probarlo, qué quedó pendiente y qué supuestos agregó a `docs/SUPUESTOS.md`. Si algo no está claro, **pregunta antes**.

### PROMPT 0 · Detección del entorno y arranque del proyecto
```
Eres el ingeniero principal del proyecto "RiesgoScore Huancayo". Lee completo el archivo PLAN_MAESTRO_CONSTRUCCION.md que te adjunto/está en esta carpeta (secciones 1 a 8). Explícame en 10 líneas qué entendiste antes de hacer nada.

Luego, sin instalar nada todavía, DETECTA el entorno de esta laptop y repórtamelo en una tabla:
- sistema operativo, terminal disponible;
- Node.js y npm (versión), Git (versión y si tiene usuario configurado), Python (si existe), GitHub CLI (si existe);
- si hay acceso a internet desde la terminal.

Después:
1. Dime qué falta instalar y dame los pasos exactos para mi sistema operativo, explicando cada comando antes de ejecutarlo (soy principiante). Ejecuta solo con mi confirmación.
2. Pregúntame si ya tengo cuentas en GitHub, Supabase, Vercel, OpenRouter y Google AI Studio. Para las que falten, dame la guía paso a paso para crearlas gratis (no crees cuentas por mí ni escribas contraseñas).
3. Crea el proyecto Next.js (App Router, TypeScript, ESLint, Tailwind) con la última versión estable, inicializa Git, crea la estructura de carpetas de la sección 3, copia este plan a docs/PLAN_MAESTRO_CONSTRUCCION.md y crea .env.example con TODAS las variables necesarias (sin valores reales) y un .gitignore que excluya .env*.
4. Configura scripts: dev, build, lint, typecheck, test (Vitest).
5. Crea el repositorio en GitHub (privado) y haz el primer commit, con mi confirmación.
Criterios de aceptación: `npm run dev` abre una página con el banner de prototipo académico; `npm run build`, `lint` y `typecheck` pasan; el repo existe en GitHub.
```

### PROMPT 1 · Verificación de fuentes reales y supuestos
```
Lee docs/PLAN_MAESTRO_CONSTRUCCION.md (secciones 1.3, 1.5, 2 y 5.2).
Tarea: verificar cada "parámetro no verificado" de la sección 1.3 en su fuente ORIGINAL (Memoria Anual 2025 en SMV, tabla de tasas activas por tipo de crédito y empresa de la SBS para Cajas Municipales, páginas de productos de cajahuancayo.com.pe). Para cada dato:
- si lo encuentras: valor exacto, URL, página o sección y fecha de consulta → docs/FUENTES.md;
- si NO lo encuentras o no carga: NO lo inventes; propón un valor razonable, márcalo como SUPUESTO con su justificación → docs/SUPUESTOS.md.
Necesito al final: mezcla de cartera por tipo de crédito (pequeña empresa, microempresa, consumo, hipotecario), rango de TEA por producto, plazos y montos mín/máx por producto, frecuencias permitidas por producto, y la definición SBS de cartera atrasada por tipo de crédito (para explicar en qué se simplifica nuestro "ratio de mora simulado").
Guarda los parámetros finales en un archivo de configuración versionado (por ejemplo, config/parametros.json) donde cada valor tenga un campo "origen": "real" (con fuente) o "supuesto".
Criterio de aceptación: no hay ningún número en config/parametros.json sin origen; FUENTES.md y SUPUESTOS.md completos.
```

### PROMPT 2 · Colab / Python: comparación de algoritmos y exportación de artefactos
```
Lee docs/PLAN_MAESTRO_CONSTRUCCION.md (secciones 1.2 y 5.1). Tengo el notebook del C2 (te lo adjunto o te indico la ruta; si no lo tienes, reconstruye la parte de datos y modelo EXACTAMENTE como se describe en 1.2: mismo DICCIONARIO, mismas agrupaciones de categorías raras, misma exclusión ética, mismo split, semilla 40129, mismo Pipeline).
Crea ml/EF_Modelos_y_Exportacion.ipynb (debe correr en Google Colab y, si hay Python local, también en local) que:
1. Reproduzca las métricas del C2 (AUC CV 0,804 ± 0,037; AUC prueba 0,731; umbral 0,15; matriz 107/103/18/72). Si no coinciden, DETENTE y avísame.
2. Compare Regresión logística, Árbol de decisión, Random Forest y Gradient Boosting (y XGBoost si está disponible) con el mismo split y CV: AUC CV ± desv., AUC prueba y, con el umbral de mínimo costo elegido SOLO en entrenamiento (FN=5, FP=1), recall, precisión, F1, exactitud y costo. Tabla y gráfico. Interpretación en español sencillo: por qué elegimos la logística (interpretabilidad, probabilidad calibrable, pocos datos, desempeño comparable).
3. Tabla de hiperparámetros usados y una búsqueda pequeña con CV de C y class_weight (explicando el manejo del desbalance). Por defecto mantener la configuración del C2.
4. Exporte a ml/artifacts/: logistica.json, kmeans.json, perfiles_uci.json, metricas_oficiales.json (incluye la comparación de algoritmos) y ml/golden/golden_predicciones.csv (id, prob, banda, segmento de los 1 000 créditos). Documenta el formato de cada JSON en docs/MODELOS.md.
5. Explicación del algoritmo para el informe en docs/MODELOS.md: cómo funciona la regresión logística (sigmoide, coeficientes, odds ratio), K-Means (centroides, inercia, silueta), variables de entrada y salida, flujo de entrenamiento y validación, métricas y limitaciones.
Explícame cómo subirlo a Colab, ejecutarlo y traer los artefactos al repo.
Criterio de aceptación: métricas del C2 reproducidas; artefactos en el repo; MODELOS.md completo.
```

### PROMPT 3 · Base de datos (OLTP) en Supabase
```
Lee docs/PLAN_MAESTRO_CONSTRUCCION.md (secciones 2, 3 y 4.1).
1. Guíame para crear el proyecto Supabase (región más cercana a Perú disponible) y poner las claves en .env.local (nunca en el código).
2. Crea migraciones SQL versionadas en supabase/migrations/ con todas las tablas de 4.1, tipos/enums, índices (por fecha_vencimiento, estado, cliente, préstamo), restricciones (montos > 0, fechas coherentes) y la fila única de estado_sistema.
3. Implementa RLS para los 3 roles tal como dice 4.1 y un trigger que cree el registro en perfiles al registrarse un usuario (rol cliente por defecto).
4. Crea 3 usuarios demo (cliente, analista, admin) con contraseñas que YO definiré y guardaré fuera del repo; documenta cómo crearlos en README.
5. Carga el catálogo de productos desde config/parametros.json.
6. Explícame cómo aplicar las migraciones (CLI de Supabase o el editor SQL), paso a paso.
Criterio de aceptación: migraciones aplicadas sin error; prueba que un cliente no puede leer datos de otro (test automatizado o script documentado).
```

### PROMPT 4 · Motor ML en TypeScript
```
Lee docs/PLAN_MAESTRO_CONSTRUCCION.md (secciones 5.1, 5.3 y 5.4) y docs/MODELOS.md.
En lib/ml/ implementa, con tipos estrictos:
- preprocesar(perfil) → vector (one-hot en el orden exacto de logistica.json + estandarización);
- predecir(perfil) → { prob_riesgo_bruta, banda, decision_sugerida };
- calibrar(prob, pi_origen=0.30, pi_objetivo) (corrección de probabilidad a priori de 5.2);
- segmentar(plazo, monto_ref, edad) → segmento con kmeans.json (log del monto, estandarizar, centroide más cercano);
- explicar(perfil) → top 5 factores que suben y top 5 que bajan (coeficiente × valor transformado) con etiquetas en español;
- montoAReferenciaUCI(monto_soles, producto) (normalización por percentiles, 5.2 punto 2);
- entrenarLogistica(datos) para la Capa 3 (regularización L2 equivalente a la de scikit-learn con C del artefacto) + evaluar (AUC, matriz, recall, precisión, F1, costo).
Pruebas obligatorias (Vitest): golden con los 1 000 créditos (error < 1e-6); segmento igual al de Python en ≥ 99 %; entrenar en TypeScript con UCI da AUC de prueba = scikit-learn ± 0,01.
Criterio de aceptación: todas las pruebas pasan; docs/MODELOS.md explica la equivalencia Python ↔ TypeScript.
```

### PROMPT 5 · Generador de cartera y "puesta al día"
```
Lee docs/PLAN_MAESTRO_CONSTRUCCION.md (secciones 2, 4.1, 5.2 y 5.5) y config/parametros.json.
Implementa en lib/generador/:
1. PRNG determinista con semilla (sin Math.random en la lógica de simulación).
2. generarCorrida({ n_clientes: 50..300, semilla?, pi_objetivo }) que SOLO AGREGA: clientes (remuestreo UCI + traducción al Perú + nombres peruanos ficticios + DNI enmascarado), billeteras con ingresos/egresos mensuales desde la fecha de registro, 1–3 préstamos por cliente entre 1-ene-2025 y hoy (algunos cancelados, vigentes, en mora), cronogramas (amortización francesa con tasa del periodo según frecuencia), pagos/atrasos según destino latente y saldo, coherencia de historial_crediticio y n_creditos_banco, score/banda/segmento al otorgar.
3. ponerAlDia(): idempotente, con lock en estado_sistema, procesa por lotes desde ultima_fecha_procesada+1 hasta hoy (America/Lima): vencimientos, cobros desde billetera, ingresos/egresos del mes, estados de préstamos, efecto de recordatorios, kpi_diario.
4. Rutas de servidor protegidas por rol (admin para generar; cualquier usuario autenticado dispara ponerAlDia al entrar, con lock) y procesamiento en lotes para no exceder el tiempo máximo de las funciones (verifica el límite actual de Vercel Hobby y documéntalo).
5. Estimación de filas antes de generar y aviso si se acerca al límite de 500 MB.
Pruebas: determinismo, idempotencia, fechas coherentes, saldos = suma de movimientos, suma de capital = monto, mora simulada dentro del rango esperado con el pi_objetivo por defecto.
Criterio de aceptación: con 150 clientes la generación termina sin errores en local y los datos pasan todas las pruebas de coherencia.
```

### PROMPT 6 · Autenticación, layout y diseño
```
Lee docs/PLAN_MAESTRO_CONSTRUCCION.md (secciones 1.5, 2 y 6).
Implementa: login, registro (rol cliente), cierre de sesión, protección de rutas por rol (middleware), layout con navegación por rol, banner fijo de prototipo académico, página pública de inicio (qué es, cómo probar, cuentas demo sin mostrar contraseñas en el repo) y página "Fuentes y supuestos" que lee FUENTES.md/SUPUESTOS.md o parametros.json.
Diseño estilo C2 (colores de 1.2), legible, responsive, accesible (contraste, focus, etiquetas), componentes reutilizables (tarjetas KPI, tablas con orden/filtro, gráficos con Recharts u otra librería estable, badges de banda Bajo/Medio/Alto con color y texto).
Al entrar cualquier usuario: llamar a ponerAlDia (sin bloquear la UI; mostrar "datos al día de hoy").
Criterio de aceptación: los 3 usuarios demo entran cada uno a su panel; un cliente no puede abrir rutas de analista/admin; la UI se ve bien en el celular.
```

### PROMPT 7 · Rol Cliente
```
Lee docs/PLAN_MAESTRO_CONSTRUCCION.md (secciones 5.3 y 6, Cliente).
Implementa: inicio (saldo, próxima cuota y días restantes, notificaciones), billetera con movimientos y cajero simulado de recarga (validaciones, límites, confirmación), solicitar préstamo (producto, monto, plazo, frecuencia según parametros.json, cuota estimada con la fórmula, formulario de perfil de 5.3 la primera vez, cálculo de cuota_sobre_ingreso y n_creditos_banco), envío a la bandeja (se guarda score bruto, calibrado, banda, segmento, factores), mis préstamos y cronograma con pago de cuota desde la billetera (saldo insuficiente → mensaje claro), notificaciones (marcar leído).
Todo registrado en movimientos y en la bitácora. Validación de formularios en cliente y servidor (zod o similar).
Criterio de aceptación: flujo completo con un cliente nuevo: registro → recarga → solicitud → (aprobación manual del analista) → ver cronograma → pagar 1 cuota → saldo y estado correctos.
```

### PROMPT 8 · Rol Analista (sin IA generativa todavía)
```
Lee docs/PLAN_MAESTRO_CONSTRUCCION.md (secciones 4.3, 5.5 y 6, Analista).
Implementa: panel de KPIs (todos los de 4.3 con su fórmula al pasar el mouse, línea base y meta rotuladas como real/simulado/propuesta) con evolución mensual desde ene-2025; bandeja de solicitudes (prob ML, banda, segmento, factores que suben/bajan, aprobar/observar/rechazar con motivo; al aprobar: préstamo + cronograma + desembolso en billetera + notificación); cartera con buscador y ficha de cliente; alertas de cuotas que vencen en ≤ 7 días con la regla transparente de 5.5 y acción sugerida; recordatorio individual y masivo (notificación + registro + efecto en simulación).
Criterio de aceptación: el analista aprueba la solicitud del Prompt 7 y el cliente ve su préstamo; las alertas muestran cuotas reales del sistema ordenadas por riesgo; los KPIs coinciden con un cálculo manual en SQL (deja la consulta de verificación en docs/KPIS.md).
```

### PROMPT 9 · IA generativa (OpenRouter principal + Gemini respaldo)
```
Lee docs/PLAN_MAESTRO_CONSTRUCCION.md (sección 5.6).
1. Verifica en las páginas oficiales los límites actuales del plan gratuito de OpenRouter (:free) y de la API de Gemini, y elige un modelo gratuito vigente de cada uno; documenta en docs/MODELOS.md (sección IA generativa) con fecha. Model IDs en variables de entorno.
2. lib/llm/: cliente para cada proveedor con timeout, 1 reintento, fallback OpenRouter → Gemini, "modo doble" opcional, salida JSON validada con esquema, caché en opiniones_ia por (entidad, proveedor, día), contador de uso diario, degradación elegante ("IA generativa no disponible", el ML sigue funcionando).
3. Funciones: segunda opinión por cliente/solicitud (coincide/no coincide con ML → "revisión del analista" si no coincide), resumen de cartera (solo agregados, sin datos personales), chat del analista con LISTA BLANCA de intenciones y parámetros validados (el LLM nunca escribe SQL; el servidor ejecuta consultas predefinidas).
4. Defensa contra inyección de instrucciones: datos del cliente siempre como datos delimitados; prompt de sistema fijo; nunca exponer claves.
5. Script o celda de Colab que evalúe al LLM en los 300 créditos de prueba UCI (en lotes, respetando el cupo; si no alcanza, muestra estratificada declarada) y compare recall/precisión/F1/exactitud con la logística → guardar en metricas_oficiales.json o metricas_llm.json.
Criterio de aceptación: con las claves configuradas, las 3 funciones responden; sin claves o sin cupo, el sistema muestra el aviso y no se rompe.
```

### PROMPT 10 · Rol Admin y Capa 3 (reentrenamiento)
```
Lee docs/PLAN_MAESTRO_CONSTRUCCION.md (secciones 5.4 y 6, Admin).
Implementa: generador (formulario N 50–300, semilla opcional, pi_objetivo, estimación de filas, progreso por lotes, historial de corridas), estado del sistema (última fecha procesada, conteos, tamaño aproximado, "Poner al día ahora"), modelos (métricas oficiales y comparación de algoritmos desde los artefactos; "Reentrenar con la cartera actual" con comparación lado a lado y el texto obligatorio de 5.4; activar/desactivar versión con confirmación), panel de IA generativa (proveedor activo, modo doble, cupo usado, probar conexión), bitácora con filtros.
Criterio de aceptación: generar 150 clientes desde la UI funciona en local; el reentrenamiento muestra la comparación y el oficial sigue activo por defecto.
```

### PROMPT 11 · Exportación para Power BI (OLAP) y guía
```
Lee docs/PLAN_MAESTRO_CONSTRUCCION.md (sección 4.2 y 4.3).
1. Ruta de admin que genere el zip en estrella/constelación (hechos y dimensiones de 4.2, dim_fecha continua 1-ene-2025 → hoy, columnas orden, UTF-8, punto decimal, LEEME.txt con diccionario).
2. Valida antes de exportar: claves únicas, integridad referencial, sin nulos en claves; si falla, no exporta y explica por qué.
3. docs/POWERBI.md: cómo cargar los CSV en Power BI Desktop con Power Query (carpeta + parámetro de ruta, como en el C2), relaciones (1:* una dirección), marcar dim_fecha como tabla de fechas, medidas DAX para cada KPI de 4.3 (fórmula exacta), y 3–4 páginas nuevas sugeridas (KPIs y metas, Cartera en el tiempo, Alertas y recordatorios, ML vs IA generativa) indicando visual, campos y qué decisión impulsa cada una. Las 5 páginas del C2 se conservan.
Criterio de aceptación: el zip abre en Excel sin caracteres raros; un script de verificación confirma la integridad; POWERBI.md completo.
```

### PROMPT 12 · Pruebas finales, documentación y DESPLIEGUE
```
Lee docs/PLAN_MAESTRO_CONSTRUCCION.md (secciones 3 y 7).
1. Ejecuta lint, typecheck, test y build de producción; corrige todo.
2. Prueba de punta a punta en local con los 3 roles siguiendo docs/GUIA_DOCENTE.md (créala: guía de 5 minutos para el docente: cuentas demo, qué probar en cada rol, qué observar).
3. Completa README.md (instalación local, variables de entorno, migraciones, usuarios demo, despliegue) y ARQUITECTURA.md (diagrama OLTP → OLAP).
4. Despliegue guiado paso a paso, explicando cada paso (soy principiante): conectar el repo de GitHub a Vercel, configurar variables de entorno de producción, aplicar migraciones en el proyecto Supabase de producción (o el mismo si así lo decidimos), configurar URL del sitio en Supabase Auth, crear usuarios demo, generar una cartera inicial de ~200 clientes y verificar que "poner al día" funciona en producción.
5. Pruebas de humo en la URL pública (lista de verificación) y en el celular.
6. Recuérdame: Supabase Free se pausa tras 7 días sin actividad → entrar al sistema durante la semana y el día antes de la sustentación.
Criterio de aceptación: URL pública funcionando con los 3 roles; GUIA_DOCENTE.md lista; ningún secreto en el repo. Al terminar, pásale el control al agente auditor (PLAN_AUDITORIA.md).
```

---

## 10. Riesgos y cómo se mitigan

| Riesgo | Mitigación |
|---|---|
| "¿Cómo sabes que el modelo funciona?" | Métricas oficiales con datos reales (UCI) + comparación con 3–4 algoritmos; lo simulado solo como consistencia |
| "Los datos son inventados" | Perfiles remuestreados de créditos reales, parámetros con fuente y supuestos documentados; el docente puede ver "Fuentes y supuestos" |
| La API gratuita del LLM falla o se agota en la demo | Caché, fallback a Gemini, aviso elegante; el ML no depende del LLM |
| Supabase se pausa | Usarlo a diario; documentado |
| Funciones lentas o tiempo excedido | Procesos en lotes, progreso visible, puesta al día incremental |
| Se llena la base gratis | Estimación de filas, límites por frecuencia, máximo por corrida |
| Confusión con la web oficial | Banner, nombre propio, sin logo oficial ni login que imite al real |
| Dos agentes pisándose | Un agente construye; el otro audita con `PLAN_AUDITORIA.md` en una rama aparte y por pull requests |
