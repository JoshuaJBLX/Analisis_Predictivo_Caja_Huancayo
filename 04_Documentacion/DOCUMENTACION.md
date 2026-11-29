# C2 · Analítica de riesgo crediticio para Caja Huancayo
**Inteligencia de Negocios (NRC 40129) · Consolidado 2 · Exposición: sábado 14 de noviembre de 2026 (clase virtual)**

Este documento explica **todo** lo que contiene el proyecto: qué datos hay, de dónde salen, qué se hizo en Google Colab, cómo está armado el Power BI y cómo responde cada parte a la rúbrica. Sirve para estudiar y para responder preguntas del docente sin tener que abrir los archivos.

---

## Índice
1. [Resumen en 1 minuto](#1-resumen-en-1-minuto)
2. [Archivos del proyecto y cómo abrirlos](#2-archivos-del-proyecto-y-cómo-abrirlos)
3. [Cumplimiento de la consigna y la rúbrica](#3-cumplimiento-de-la-consigna-y-la-rúbrica)
4. [Parte 1 · Contexto y preparación de datos](#4-parte-1--contexto-y-preparación-de-datos)
5. [Parte 2 · Análisis y visualización (5 técnicas)](#5-parte-2--análisis-y-visualización-5-técnicas)
6. [Parte 3 · Modelos de Machine Learning](#6-parte-3--modelos-de-machine-learning)
7. [Recomendaciones y llamado a la acción](#7-recomendaciones-y-llamado-a-la-acción)
8. [Limitaciones (dilas antes de que te las pregunten)](#8-limitaciones)
9. [Power BI: modelo, medidas y páginas](#9-power-bi-modelo-medidas-y-páginas)
10. [Preguntas probables del docente y cómo responderlas](#10-preguntas-probables-del-docente)
11. [Glosario simple](#11-glosario-simple)
12. [Referencias](#12-referencias)
13. [Pendiente](#13-pendiente)

---

## 1. Resumen en 1 minuto

| | |
|---|---|
| **Empresa** | Caja Municipal de Ahorro y Crédito de Huancayo (real; continuación del parcial). |
| **Problema** | La mora subió de **3,79 % (dic-25) a 4,44 % (jun-26)** y superó la meta de **4,0 %** que propusimos. |
| **Pregunta de negocio** | ¿Qué características del solicitante anticipan que no pagará, y cómo usarlas para aprobar mejor? |
| **Datos** | Contexto **real** de la Caja (Memoria Anual 2025, PCR jun-2026) + **South German Credit** (UCI): 1 000 créditos reales con resultado conocido (700 buenos, 300 malos), usado como referencia porque la Caja no publica datos de clientes. |
| **Técnicas de análisis** | 5: estadística descriptiva, histogramas, boxplot, correlación + dispersión, tasa de mal pago por perfil. |
| **Modelos ML** | **Regresión logística** (supervisado: puntaje de riesgo) + **K-Means** (no supervisado: segmentos). |
| **Resultado clave** | Con el umbral de negocio 0,15, el modelo **detecta 80 % de los malos pagadores** y **reduce 57 % el costo de errores** frente a aprobar a todos. |
| **Decisión** | Política por **3 bandas de riesgo** (Bajo / Medio / Alto) + estrategia por **3 segmentos**. |
| **Herramientas** | Google Colab (Python: pandas, scikit-learn, matplotlib) + Power BI Desktop (modelo estrella, 5 páginas). |

---

## 2. Archivos del proyecto y cómo abrirlos

Carpeta base: `Semana 13 (09-15 nov)\Material\C2_CajaHuancayo\`

| Carpeta / archivo | Qué es |
|---|---|
| `00_PARA_SUBIR\` | **Lo que se entrega**: presentación (PDF y PPTX), dashboard `.pbix` y notebook `.ipynb`. |
| `01_Datos\SouthGermanCredit.asc` | Datos originales (1 000 filas × 21 columnas, códigos numéricos). |
| `01_Datos\codetable.txt` | Diccionario oficial: qué significa cada código. |
| `01_Datos\read_SouthGermanCredit.R` | Script oficial de lectura del autor (referencia). |
| `02_Colab\C2_CajaHuancayo_RiesgoCrediticio.ipynb` | **Notebook ejecutado** (41 celdas) con análisis, modelos e interpretaciones. |
| `03_PowerBI\C2_CajaHuancayo_Dashboard.pbix` | **Dashboard final** (un solo archivo; es el que se abre para exponer). |
| `03_PowerBI\C2Riesgo.pbip` + carpetas `.Report` y `.SemanticModel` | Mismo dashboard en formato proyecto (respaldo editable). |
| `03_PowerBI\datos\*.csv` | 16 tablas que exporta el notebook y que lee Power BI. |
| `04_Documentacion\DOCUMENTACION.md` | Este documento. |
| `04_Documentacion\capturas\` | Capturas **reales** de las 5 páginas y del modelo estrella (para la PPT). |
| `_recursos\` | Archivos técnicos de sincronización (no se entregan). |

**Abrir el notebook en Colab:** colab.research.google.com → Archivo → Subir notebook → elegir el `.ipynb`. Ya trae las salidas; para volver a ejecutarlo: Entorno de ejecución → Ejecutar todas (descarga los datos solo).

**Abrir el dashboard:** doble clic en `C2_CajaHuancayo_Dashboard.pbix`. Los datos ya están cargados dentro del archivo.
- Si se mueve la carpeta y se quiere **Actualizar**, cambiar la ruta en *Inicio → Transformar datos → Editar parámetros → `RutaDatos`* (debe terminar en `\datos\`).

**Capturas para la PPT** (reales, tomadas de Power BI):

| Archivo | Contenido |
|---|---|
| `p1_contexto.jpg` | Página 1 · Contexto de Caja Huancayo |
| `p2_perfil_riesgo.jpg` | Página 2 · Perfil de riesgo |
| `p3_modelo_riesgo.jpg` | Página 3 · Regresión logística |
| `p4_segmentacion_kmeans.jpg` | Página 4 · K-Means |
| `p5_decisiones.jpg` | Página 5 · Política de crédito |
| `modelo_estrella.jpg` | Vista de modelo: **esquema estrella real** (corrige el error del parcial) |

---

## 3. Cumplimiento de la consigna y la rúbrica

Rúbrica: 4 criterios × 5 puntos = 20.

| Criterio (nivel 5 pts) | Qué lo cumple | Dónde está |
|---|---|---|
| **1. Contexto y preparación**: problema muy bien contextualizado; datos limpios, pertinentes y suficientes. | Caso real con cifras oficiales (mora, colocaciones, deudores, comparación con 11 CMAC). Problema y pregunta de negocio explícitos. Origen de datos con DOI y licencia. 11 verificaciones de calidad, decodificación, agrupación de categorías raras, decisión sobre atípicos y exclusión ética de 2 variables. | Notebook sección 1 · Power BI página 1 · tabla `calidad_datos` |
| **2. Análisis y visualización**: más de 2 técnicas; visuales profesionales; interpretación orientada a decisiones. | **5 técnicas** (pide mínimo 2). Cada gráfico del notebook tiene: ¿Qué muestra? ¿Qué patrones? ¿Qué implica para la Caja? Dashboard con colores institucionales (rojo/azul/dorado). | Notebook sección 2 · Power BI página 2 |
| **3. Modelo ML**: funcional, precisión técnica y decisiones estratégicas. | **Dos** modelos que funcionan y se integran: logística (AUC 0,80 en validación, 0,73 en prueba, matriz de confusión, precisión, recall, costo) y K-Means (codo + silueta). Umbral elegido con criterio de negocio (costos 5:1). Variables de entrada/salida, herramientas y valor de negocio definidos. | Notebook sección 3 · Power BI páginas 3, 4 y 5 |
| **4. Exposición**: data storytelling; integra dashboards. | Historia **Contexto → Problema → Análisis → Solución → Acción**: las 5 páginas del dashboard siguen ese orden. | PPT en Canva + demo del Power BI (pendiente) |

Lo que pide la consigna, punto por punto:

| Consigna | Respuesta del proyecto |
|---|---|
| Empresa real o ficticia | Real: Caja Huancayo. |
| Origen de los datos | Real de la Caja (Memoria 2025, PCR) + dataset público UCI. |
| Limpieza | Sección 4.4 de este documento. |
| Al menos 2 técnicas vistas en clase | 5 técnicas. |
| Explicar cada gráfico (qué muestra, patrones, implicancias) | En el notebook, debajo de cada gráfico. Resumen en la sección 5. |
| Diseño del modelo, variables de entrada y salida | Sección 6. |
| Herramientas | Python/scikit-learn en Colab; Power BI. |
| Valor para el negocio y decisiones | Secciones 6 y 7. |
| Exposición 8–10 min con dashboards | Pendiente (PPT + guía). |

---

## 4. Parte 1 · Contexto y preparación de datos

### 4.1 Caso: Caja Huancayo (datos REALES)

| Indicador | 2021 | 2022 | 2023 | 2024 | 2025 |
|---|---|---|---|---|---|
| Colocaciones (S/ millones) | 6 004 | 7 210 | 7 960 | 8 644 | **9 393** |
| Deudores | 457 946 | 556 135 | 611 438 | 619 072 | **665 064** |
| Ratio de mora (dic.) | 3,09 % | 3,45 % | 3,85 % | 4,63 % | **3,79 %** |

- **Jun-26: mora 4,44 %** (PCR, p. 8). Vuelve a superar la meta de 4,0 %.
- La **meta de 4,0 %** la propone el grupo (no es oficial de la Caja). Decirlo así si preguntan.
- **Mora de las 11 CMAC a nov-25** (SBS, citado en la Memoria): Huancayo 4,21 % es la **más baja**; Del Santa 11,77 % la más alta. Mensaje: la Caja es líder, pero la mora sube y hay que actuar **en la admisión**.
- Fuentes: Memoria Anual 2025 (pp. 36-45) y PCR, informe de clasificación jun-2026 (p. 8).

### 4.2 Problema y pregunta de negocio
- **Problema:** la mora pasó de 3,79 % a 4,44 % en seis meses y superó la meta de 4,0 %.
- **Pregunta:** ¿Qué características del solicitante anticipan que no pagará, y cómo usarlas para aprobar mejor?
- **Por qué analítica:** hoy la decisión depende mucho del criterio del analista; un puntaje de riesgo la hace más rápida y consistente.

### 4.3 Datos para el modelo: South German Credit (UCI)

| Atributo | Valor |
|---|---|
| Nombre | South German Credit (id 522 en UCI) |
| DOI / licencia | 10.24432/C5X89F · CC BY 4.0 (uso libre citando) |
| Autor | Ulrike Grömping (2019): versión **corregida** del clásico Statlog German Credit, que tenía códigos mal etiquetados. |
| Tamaño | 1 000 créditos × 21 columnas (20 variables + resultado) |
| Resultado | `kredit`: 1 = pagó (700), 0 = no pagó (300) |
| Época / moneda | 1973–1975, marcos alemanes (DM) |
| Detalle importante | Los malos pagadores están **sobrerrepresentados** (30 %) a propósito, para que el modelo aprenda mejor. |
| Matriz de costos sugerida | Aprobar a un mal pagador cuesta **5**; rechazar a un buen pagador cuesta **1**. |

**¿Por qué estos datos?**
1. La Caja **no publica** datos de clientes (secreto bancario).
2. Son créditos **reales** con resultado conocido, de una entidad similar a una caja (banco regional).
3. Es un dataset académico reconocido, con diccionario oficial.
4. **El método es lo que se transfiere**: el mismo código se reentrena con los datos de la Caja.

**Nota técnica (honesta):** la página de UCI estaba bloqueada desde nuestro entorno. El notebook intenta primero UCI y, si falla, usa una **copia idéntica** publicada en GitHub (se verificaron 3 copias iguales). En Colab normal debería cargar directo de UCI.

### 4.4 Preparación y limpieza (11 verificaciones)

| Verificación | Resultado | Acción |
|---|---|---|
| Valores nulos | 0 | Ninguna |
| Filas duplicadas | 0 | Ninguna |
| Códigos fuera del diccionario | 0 | Todos se tradujeron a etiquetas en español |
| Rango de plazo | 4 a 72 meses | Válido |
| Rango de monto | 250 a 18 424 DM | Válido |
| Rango de edad | 19 a 75 años | Válido |
| Atípicos de plazo (IQR) | 70 | **Se conservan**: son créditos reales |
| Atípicos de monto (IQR) | 72 | Se conservan; para K-Means se usa el **logaritmo** del monto |
| Atípicos de edad (IQR) | 23 | Se conservan |
| Categorías raras (< 30 créditos) | 7 | Agrupadas: propósito → "Poco frecuentes"; n.° de créditos → "4 o más"; tipo de empleo → "No calificado" |
| Variables excluidas por ética | 2 | **Sexo/estado civil** y **trabajador extranjero** no se usan para decidir crédito |

Otras transformaciones:
- **Decodificación:** los códigos (1, 2, 3…) se reemplazan por etiquetas en español según `codetable.txt`. Ejemplo: `laufkont = 1` → "Sin cuenta corriente".
- **Variable objetivo:** `mal_pagador = 1` si `kredit = 0`.
- **Variables derivadas** para el dashboard: `rango_monto`, `rango_plazo`, `rango_edad` (con columnas de orden).
- **¿Por qué agrupar categorías raras?** Con pocas observaciones el modelo da pesos inestables. Ejemplo: "Negocio" tenía 12 créditos y salía con un efecto contradictorio.

---

## 5. Parte 2 · Análisis y visualización (5 técnicas)

En el notebook, cada gráfico tiene su interpretación. Aquí está el resumen.

### Técnica 1 · Estadística descriptiva

| Variable | Media | Mediana | Desv. est. | Mín. | Máx. | Media vs mediana |
|---|---|---|---|---|---|---|
| Plazo (meses) | 20,9 | 18,0 | 12,1 | 4 | 72 | +16 % |
| Monto (DM) | 3 271 | 2 320 | 2 823 | 250 | 18 424 | **+41 %** |
| Edad (años) | 35,5 | 33,0 | 11,4 | 19 | 75 | +8 % |

- **Muestra:** valores típicos de cada variable.
- **Patrón:** en el monto, la media es 41 % mayor que la mediana porque pocos créditos muy grandes "jalan" el promedio.
- **Implicancia:** para hablar del cliente típico se usa la **mediana** (2 320 DM). Por eso la tarjeta del dashboard usa mediana.
- **Malos vs buenos (medianas):** los malos piden **más plazo (24 vs 18 meses)**, algo más de monto (2 575 vs 2 244 DM) y son algo más jóvenes (31 vs 34 años).

### Técnica 2 · Histogramas
- **Muestra:** cómo se reparten monto, plazo y edad.
- **Patrón:**
  - Los plazos se concentran en **12, 24 y 36 meses** (productos estándar; 24 y 12 son los más comunes).
  - Los montos tienen **cola larga a la derecha**: la mayoría está por debajo de 4 000 DM y pocos superan 10 000.
  - Los solicitantes son mayoritariamente **jóvenes de 25 a 40 años**.
- **Implicancia:**
  - Las reglas pueden diseñarse por **tramos de plazo** (12 / 24 / 36+).
  - Los pocos montos altos concentran exposición y merecen una evaluación aparte.

### Técnica 3 · Diagrama de caja (boxplot)
- **Muestra:** mediana, dispersión y atípicos, separando buenos y malos pagadores.
- **Patrón:**
  - La caja del plazo de los malos pagadores llega hasta **36 meses**; en los buenos, hasta 24.
  - En el monto, los malos tienen una caja más alta y más atípicos sobre 10 000 DM.
  - La **edad casi no cambia** entre buenos y malos.
  - Hay atípicos (70 en plazo, 72 en monto, 23 en edad), pero son reales.
- **Implicancia:**
  - Los **créditos de más de 24 meses** deberían pasar por una evaluación reforzada.
  - La edad sola no sirve para decidir.
  - Los atípicos no se borran porque son clientes reales.

### Técnica 4 · Correlación y diagrama de dispersión
- **Muestra:** relación lineal entre variables numéricas (Pearson).
- **Patrón:** **plazo y monto r = 0,62** (a más monto, más plazo). Con el no pago: plazo **0,21**, monto **0,15**, edad **−0,09**.
- **Implicancia:** ninguna variable sola predice el no pago. Por eso se necesita un **modelo que combine variables**, que es justamente lo que hace la regresión logística.

### Técnica 5 · Tasa de mal pago por perfil (categóricas)

| Variable | Más riesgo | Menos riesgo |
|---|---|---|
| Estado de la cuenta | Sin cuenta corriente **49 %** | Saldo ≥ 200 DM o sueldo **12 %** |
| Historial crediticio | Retrasos en el pasado **62 %** | Todos los créditos pagados **17 %** |
| Ahorro | Sin ahorro **36 %** | 500 a 1 000 DM **12 %** |
| Antigüedad en el empleo | < 1 año **41 %** | 4 a 7 años **22 %** |
| Plazo | > 36 meses **52 %** | ≤ 12 meses **21 %** |

- **Muestra:** porcentaje de no pago en cada grupo (promedio general: 30 %).
- **Patrón:** el riesgo se **cuadruplica** según cuenta, historial y ahorro.
- **Implicancia:** son variables que la Caja **ya pide** en una solicitud. Se pueden usar desde hoy como alertas.

---

## 6. Parte 3 · Modelos de Machine Learning

### 6.1 Modelo 1 · Regresión logística (supervisado, clasificación)

| Elemento | Detalle |
|---|---|
| **Objetivo** | Estimar la **probabilidad de que un solicitante no pague** (puntaje de riesgo de 0 a 1). |
| **Variable de salida (y)** | `mal_pagador` (1 = no pagó, 0 = pagó). |
| **Variables de entrada (X)** | 18: 15 categóricas (estado de cuenta, historial, propósito, ahorro, antigüedad en el empleo, cuota sobre ingreso, otros deudores, años de residencia, patrimonio, otros planes de pago, vivienda, n.° de créditos, tipo de empleo, dependientes, teléfono) + 3 numéricas (plazo, monto, edad). |
| **Excluidas** | Sexo/estado civil y trabajador extranjero (ética, no discriminar). |
| **Preparación** | One-hot para categóricas; estandarización (StandardScaler) para numéricas; todo en un `Pipeline` de scikit-learn. |
| **División** | 70 % entrenamiento (700) / 30 % prueba (300), estratificada, semilla 40129. |
| **Validación** | Validación cruzada de 5 pliegues en entrenamiento. |
| **Herramientas** | Python, pandas, scikit-learn (`LogisticRegression`), matplotlib, en Google Colab. |

**Desempeño**

| Métrica | Valor | Cómo se lee |
|---|---|---|
| AUC validación cruzada | **0,80** (± 0,04) | Si tomo un mal y un buen pagador al azar, el modelo le da más riesgo al malo en el 80 % de los casos. |
| AUC prueba (300 créditos nuevos) | **0,73** | Desempeño aceptable con datos que el modelo nunca vio. |

**Umbral de decisión: ¿desde qué probabilidad se considera "riesgoso"?**
- El estándar es 0,50, pero **aprobar a un mal pagador cuesta 5 veces más** que rechazar a uno bueno.
- Se probaron umbrales de 0,05 a 0,95 con validación cruzada **solo con datos de entrenamiento**, y se eligió el de **menor costo: 0,15**.

| En los 300 créditos de prueba | Umbral estándar 0,50 | **Umbral de negocio 0,15** |
|---|---|---|
| Exactitud | 71,3 % | 59,7 % |
| Precisión | 52,4 % | 41,1 % |
| **Malos detectados (recall)** | 48,9 % (44 de 90) | **80,0 % (72 de 90)** |
| Malos que se escapan (FN) | 46 | **18** |
| Buenos rechazados o revisados (FP) | 40 | 103 |
| **Costo de errores** (FN×5 + FP×1) | 270 | **193** |

- **Aprobar a todos** costaría 90 × 5 = **450**. Con el modelo: 193, es decir **57 % menos**.
- **Ojo con la exactitud:** baja con 0,15, pero no importa: en crédito lo caro es dejar pasar a un mal pagador. Los 103 "falsos positivos" **no se rechazan**: pasan a **evaluación reforzada** (banda media) o piden garantía.

**Matrices de confusión (prueba)**

| Umbral 0,50 | Predice buen | Predice mal |
|---|---|---|
| Buen pagador | 170 | 40 |
| Mal pagador | 46 | 44 |

| Umbral 0,15 | Predice buen | Predice mal |
|---|---|---|
| Buen pagador | 107 | 103 |
| Mal pagador | 18 | 72 |

**Factores que más pesan** (coeficientes; odds ratio = cuántas veces cambian las "chances" de no pagar)

| Aumentan el riesgo | OR | Reducen el riesgo | OR |
|---|---|---|---|
| Sin cuenta corriente | 2,75 | Todos los créditos de este banco pagados | 0,36 |
| Propósito: reparaciones | 2,31 | Propósito: auto nuevo | 0,43 |
| Historial: cuenta crítica / créditos en otras entidades | 2,22 | Cuenta con saldo ≥ 200 DM o sueldo | 0,44 |
| Sin ahorro | 2,11 | Ahorro 500 a 1 000 DM | 0,48 |
| Retrasos en el pasado | 1,85 | Cuenta con saldo 0 a 200 DM | 0,51 |
| Propósito: otros | 1,71 | 4 a 7 años en el empleo | 0,57 |

> "Cuenta crítica / créditos en otras entidades" sale con más riesgo que "créditos al día" en este dataset. Si preguntan, se explica así: en el contexto alemán de 1973-75, tener deudas en otras entidades era señal de sobreendeudamiento. En la Caja equivaldría a revisar la central de riesgos (RCC).

**Bandas de riesgo** (puntaje fuera de muestra para los 1 000 créditos)

| Banda | Regla | Créditos | % | No pago REAL |
|---|---|---|---|---|
| Bajo | probabilidad < 0,15 | 415 | 41,5 % | **10,8 %** |
| Medio | 0,15 a 0,50 | 332 | 33,2 % | **31,0 %** |
| Alto | ≥ 0,50 | 253 | 25,3 % | **60,1 %** |

El puntaje **sí ordena el riesgo**: de 11 % a 60 % de no pago real.
- *Detalle técnico:* para los 700 de entrenamiento se usó `cross_val_predict`, así ningún crédito se puntúa con un modelo que ya lo vio.

### 6.2 Modelo 2 · K-Means (no supervisado, segmentación)

| Elemento | Detalle |
|---|---|
| **Objetivo** | Agrupar solicitantes parecidos para diseñar **productos y estrategias** por segmento. |
| **Variables de entrada** | Plazo, **logaritmo** del monto y edad, estandarizadas. El resultado (pagó o no) **no** se usa: es no supervisado. |
| **Salida** | Segmento (S1, S2, S3). |
| **Elección de k** | Método del codo (la inercia baja fuerte hasta k = 3) + silueta más alta en **k = 3 (0,349)**, frente a k = 2 (0,345) y k = 4 (0,298). |
| **Herramienta** | scikit-learn `KMeans` (n_init = 10, semilla 40129). |

| Segmento | Créditos | Plazo prom. | Monto prom. (DM) | Edad prom. | No pago |
|---|---|---|---|---|---|
| **S1 · Créditos grandes y largos** | 287 | 35 meses | 6 374 | 34 | **40 %** |
| **S2 · Jóvenes con créditos pequeños** | 516 | 15 meses | 1 922 | 30 | 28 % |
| **S3 · Adultos con créditos pequeños** | 197 | 15 meses | 2 284 | 53 | **20 %** |

- **Por qué es útil:** aunque K-Means no conoce quién pagó, los segmentos salen con **riesgos distintos** (40 %, 28 %, 20 %).
- **Los nombres** se pusieron según el perfil de cada grupo.

### 6.3 Integración de los dos modelos: segmento × banda

| Tasa real de no pago | Bajo | Medio | Alto | Total |
|---|---|---|---|---|
| S1 · Grandes y largos | 10,9 % (64) | 35,5 % (93) | **57,7 % (130)** | 40,1 % |
| S2 · Jóvenes | 11,4 % (229) | 31,2 % (186) | 60,4 % (101) | 28,1 % |
| S3 · Adultos | **9,8 % (122)** | 22,6 % (53) | 72,7 % (22) | 20,3 % |

(entre paréntesis: número de créditos)

- **Lectura:** dentro de cada segmento, la banda **sigue separando** buenos de malos.
- **Grupo más crítico:** S1 en banda Alta, 130 créditos con 58 % de no pago.
- **Grupo más seguro:** S3 en banda Baja, 122 créditos con 10 %.
- **Cuidado:** S3-Alto tiene 72,7 %, pero son **solo 22 créditos**. No exagerar ese dato.

---

## 7. Recomendaciones y llamado a la acción

| Situación | Acción recomendada |
|---|---|
| **Banda Baja** (41,5 % de solicitudes, 10,8 % de no pago) | **Aprobación ágil** con menos requisitos. Libera tiempo de los analistas. |
| **Banda Media** (33,2 %, 31 %) | **Evaluación reforzada**: verificar ingresos y RCC, pedir garante, ajustar monto o plazo. |
| **Banda Alta** (25,3 %, 60 %) | Aprobar **solo con garantía o garante**; si no, reducir monto o rechazar. |
| **S1 · Grandes y largos** (40 %) | Limitar plazos > 36 meses, exigir garante y seguimiento desde la primera cuota. |
| **S2 · Jóvenes** (28 %) | **Créditos escalonados**, cuenta de ahorro y educación financiera. |
| **S3 · Adultos** (20 %) | **Fidelizar**: ofertas preaprobadas y mejores tasas. |

**Llamado a la acción:** que Caja Huancayo entrene **este mismo modelo con sus propios datos históricos** (core de créditos y el repositorio centralizado que propusimos en el parcial) y lo use como **puntaje de admisión** en las agencias.
- **Meta:** volver a una mora ≤ 4,0 %, frenando en la admisión a **8 de cada 10 malos pagadores**.

**Valor para el negocio:**
- Menos mora: se detectan más malos pagadores antes de desembolsar.
- Menos costo de errores: −57 % frente a aprobar a todos.
- Decisiones más rápidas y consistentes entre agencias.
- Productos según segmento.

---

## 8. Limitaciones
1. **Datos de referencia:** son créditos alemanes de 1973-75. Las cifras exactas **no son de la Caja**; lo que se transfiere es el **método**. Hay que recalcular todo con datos de la Caja.
2. **Muestra sesgada a propósito:** 30 % de malos pagadores (mucho más que la mora real de la Caja, 4,44 %). Las probabilidades sirven para **ordenar** el riesgo, no como tasa real.
3. **AUC 0,73 en prueba:** aceptable, mejorable con variables de microfinanzas (sector, ventas, región, clima).
4. **Costo 5:1:** es la matriz sugerida por UCI. La Caja debería calcular la suya: pérdida por crédito castigado vs ganancia por crédito bueno.
5. **Mejoras:** comparar con árbol de decisión o random forest, actualizar el modelo cada trimestre y vigilar sesgos.

---

## 9. Power BI: modelo, medidas y páginas

### 9.1 Modelo de datos: esquema estrella
![Modelo estrella](capturas/modelo_estrella.jpg)

- **Tabla de hechos:** `fact_creditos` (1 000 filas, una por crédito). Contiene variables, rangos, resultado real, probabilidad del modelo, banda y segmento.
- **5 dimensiones**, todas con relación **1 a muchos (1:\*)** hacia `fact_creditos` y filtro en una sola dirección:

| Dimensión | Clave | Columnas extra |
|---|---|---|
| `dim_banda` | banda_riesgo | orden, regla, acción |
| `dim_segmento` | segmento | orden, descripción, estrategia |
| `dim_estado_cuenta` | estado_cuenta | orden |
| `dim_historial` | historial_crediticio | orden |
| `dim_ahorro` | ahorro | orden |

- La columna `orden` sirve para ordenar categorías lógicamente (Bajo → Medio → Alto), no alfabéticamente.
- **Tablas de apoyo** (sin relación; resultados ya calculados en Colab): `real_mora_caja`, `real_anual_caja`, `real_cmac_nov25`, `indicadores_modelo`, `metricas_modelo`, `matriz_confusion`, `factores_top`, `umbral_costos`, `kmeans_codo`, `calidad_datos`.
- En la vista de modelo hay **dos pestañas**: "Modelo estrella" (solo la estrella, para la PPT) y "Todas las tablas".
- **Origen:** los 16 CSV de `03_PowerBI\datos\`, leídos con el parámetro `RutaDatos`. Modo **Importación**.

### 9.2 Medidas DAX principales

| Medida | Fórmula | Uso |
|---|---|---|
| Créditos | `COUNTROWS(fact_creditos)` | Conteo |
| Malos pagadores | `SUM(fact_creditos[mal_pagador])` | Conteo de no pago |
| **Tasa de mal pago** | `DIVIDE([Malos pagadores], [Créditos])` | KPI central de casi todos los gráficos |
| Monto mediano | `MEDIAN(fact_creditos[monto_dm])` | Cliente típico |
| Plazo / Edad / Monto promedio | `AVERAGE(...)` | Perfil de segmentos |
| % de solicitudes | `DIVIDE([Créditos], CALCULATE([Créditos], ALL(fact_creditos)))` | Peso de cada banda |
| Mora real / Meta de mora | `DIVIDE(SUM(real_mora_caja[mora_pct]), 100)` | Página 1 |
| AUC prueba / validación | `CALCULATE(MAX(indicadores_modelo[valor]), indicador = "...")` | Tarjetas página 3 |
| Recall negocio | `CALCULATE(MAX(metricas_modelo[sensibilidad_recall]), tipo_umbral = "Umbral de negocio")` | "Malos detectados 80 %" |
| Costo por umbral | `SUM(umbral_costos[costo])` | Curva de costo |
| Inercia (WCSS) | `SUM(kmeans_codo[inercia_wcss])` | Gráfico del codo |

Las tarjetas usan medidas de **texto** con `FORMAT` (ej. `Mal pago (%) = FORMAT([Tasa de mal pago], "0.0%")`) para que el título de la tarjeta sea legible.

### 9.3 Páginas del dashboard (historia de datos)

Tema propio "TemaC2CajaHuancayo":
- Rojo **#C8102E**: riesgo / Caja Huancayo.
- Azul marino **#1F3A5F**: bueno / estable.
- Dorado **#C9A227**.
- Fondo gris claro, encabezado azul con línea roja.

**Página 1 · Contexto: Caja Huancayo** (datos REALES) — *¿Cuál es el problema?*
![Página 1](capturas/p1_contexto.jpg)
- Tarjetas:
  - Colocaciones S/ 9 393 MM
  - Deudores 665 064
  - Mora dic-25 3,79 %
  - Mora jun-26 4,44 % (meta ≤ 4,0 %)
- Líneas: mora real vs meta (dic-21 a jun-26).
- Barras: mora de las 11 CMAC (Huancayo en rojo, la más baja).
- Columnas: colocaciones 2021-2025.
- Recuadro con **problema** y **pregunta de negocio**.

**Página 2 · Perfil de riesgo** (técnicas descriptivas) — *¿Quiénes no pagan?*
![Página 2](capturas/p2_perfil_riesgo.jpg)
- Tarjetas: 1 000 créditos · 30,0 % mal pago · mediana 2 320 DM · plazo 20,9 meses.
- **Filtros:** propósito, rango de edad, segmento.
- Tasa de mal pago por estado de cuenta, historial y ahorro.
- Créditos por rango de monto (buenos vs malos).
- Tasa por plazo (21 % → 52 %).
- Dispersión monto vs plazo (r = 0,62).
- **Para la demo:** filtrar un propósito o rango de edad y mostrar cómo cambian las tasas.

**Página 3 · Modelo de riesgo** (regresión logística) — *¿Podemos predecirlo?*
![Página 3](capturas/p3_modelo_riesgo.jpg)
- Tarjetas: AUC 0,80 / 0,73 · 80 % malos detectados · 57 % menos costo.
- Dos matrices de confusión (0,50 vs 0,15).
- Tabla de métricas.
- Curva de costo por umbral.
- Mal pago real por banda (10,8 % / 31,0 % / 60,1 %).
- Top 12 factores (rojo sube, azul baja).

**Página 4 · Segmentación K-Means** — *¿Qué tipos de clientes hay?*
![Página 4](capturas/p4_segmentacion_kmeans.jpg)
- Tabla de perfil de los 3 segmentos y filtro de segmento.
- Dispersión plazo vs monto coloreada por segmento.
- Gráfico del codo.
- Matriz segmento × banda.

**Página 5 · Decisiones para la Caja** — *¿Qué hacemos?*
![Página 5](capturas/p5_decisiones.jpg)
- Política por banda (regla, solicitudes, % del total, mal pago real, acción).
- Estrategia por segmento.
- **Llamado a la acción.**

---

## 10. Preguntas probables del docente

**¿Por qué no usaron datos reales de la Caja?**
Porque la Caja no publica datos por cliente (secreto bancario). Usamos datos **reales de la Caja para el contexto** (mora, colocaciones, comparación con CMAC) y un dataset público de créditos reales para **construir y probar el método**. El llamado a la acción es reentrenarlo con los datos propios de la Caja.

**¿Por qué datos de 1973?**
Es el dataset académico estándar de riesgo crediticio, con diccionario oficial y corregido en 2019. Las relaciones que encontramos (sin ahorro, con retrasos o con plazos largos → más riesgo) son las mismas que usa cualquier analista de crédito hoy. Las cifras exactas se recalculan con datos de la Caja.

**¿Por qué la exactitud baja de 71 % a 60 % con el umbral 0,15?**
Porque optimizamos el **costo**, no la exactitud. Dejar pasar a un mal pagador cuesta 5 veces más. Con 0,15 detectamos 80 % de los malos (vs 49 %) y el costo baja de 270 a 193.

**¿Por qué 0,15 y no otro umbral?**
Lo elegimos con **validación cruzada solo en entrenamiento**, para no "hacer trampa" mirando la prueba. En la prueba, la curva de costo es casi plana entre 0,15 y 0,30 (costos entre 181 y 193). El mínimo exacto en prueba está en 0,25 (181), pero elegir el umbral mirando la prueba sería sobreajustar. La conclusión no cambia: cualquier umbral bajo es mucho mejor que 0,50 (270) o que aprobar a todos (450).

**¿Qué significa AUC 0,73?**
Que el 73 % de las veces el modelo le da más riesgo a un mal pagador que a un buen pagador elegidos al azar. 0,5 sería adivinar; 1,0 sería perfecto. Entre 0,7 y 0,8 se considera aceptable o bueno.

**¿Por qué k = 3 en K-Means?**
En el método del codo, la inercia baja fuerte hasta 3 y luego se aplana. Además, la silueta es la más alta en k = 3 (0,349).

**¿Por qué excluyeron sexo y nacionalidad?**
Por ética y para no discriminar: no deben decidir un crédito.

**¿Limpiaron los datos? No tenían nulos.**
Sí: verificamos nulos, duplicados, códigos y rangos (11 controles). Decodificamos a etiquetas, agrupamos categorías raras porque daban coeficientes inestables, tratamos los atípicos (se conservan; logaritmo para K-Means) y excluimos 2 variables por ética.

**¿Dónde está el esquema estrella?**
En la vista de modelo de Power BI (pestaña "Modelo estrella"): `fact_creditos` al centro y 5 dimensiones con relación 1 a muchos.

**¿Cuánto costaría implementarlo?**
La Caja ya tiene los datos en su core. El modelo es una regresión logística, muy liviana: se puede calcular en una hoja o en el sistema de admisión. El costo principal es el tiempo del equipo de riesgos para reentrenarlo y validarlo.

---

## 11. Glosario simple

| Término | Significado simple |
|---|---|
| Mora (ratio) | % de la cartera de créditos que está atrasada. |
| Supervisado | El modelo aprende con ejemplos donde ya sabemos la respuesta (pagó o no). |
| No supervisado | El modelo agrupa sin conocer la respuesta. |
| Regresión logística | Modelo que calcula una probabilidad entre 0 y 1. |
| K-Means | Algoritmo que forma k grupos de elementos parecidos. |
| Matriz de confusión | Tabla de aciertos y errores: reales vs predichos. |
| Precisión | De los que el modelo marcó como malos, cuántos lo eran. |
| Recall (sensibilidad) | De todos los malos reales, cuántos detectó el modelo. |
| AUC | Capacidad del modelo para ordenar el riesgo (0,5 = azar, 1 = perfecto). |
| Umbral | Probabilidad a partir de la cual se considera "riesgoso". |
| Odds ratio | Cuántas veces cambian las chances de no pagar por tener esa característica. |
| Validación cruzada | Entrenar y probar varias veces con partes distintas de los datos. |
| Inercia (WCSS) | Qué tan juntos están los puntos dentro de cada grupo (menor = más compactos). |
| Silueta | Qué tan bien separados están los grupos (más alto = mejor). |
| Esquema estrella | Modelo con una tabla de hechos al centro y dimensiones alrededor. |

---

## 12. Referencias
- Caja Municipal de Ahorro y Crédito de Huancayo S.A. (2026). *Memoria Anual 2025*. Huancayo.
- Pacific Credit Rating – PCR (2026). *Caja Municipal de Ahorro y Crédito de Huancayo S.A.: informe de clasificación al 30 de junio de 2026*. Lima.
- Grömping, U. (2019). *South German Credit Data: Correcting a Widely Used Data Set*. Reports in Mathematics, Physics and Chemistry, Beuth University of Applied Sciences Berlin.
- UCI Machine Learning Repository (2019). *South German Credit* [Dataset]. https://doi.org/10.24432/C5X89F
- Alonzo Huamán, M. (2026). *Inteligencia de Negocios: semanas 9 a 12* [diapositivas de clase]. Universidad Continental.

---

## 13. Pendiente
- [ ] **PPT en Canva** (estilo Caja Huancayo, storytelling Contexto → Problema → Solución → Acción, **sin cronograma**, con las capturas reales de `capturas/`).
- [ ] **Guía de exposición** para los 4 integrantes (8–10 min, partes equitativas, demo del Power BI).
