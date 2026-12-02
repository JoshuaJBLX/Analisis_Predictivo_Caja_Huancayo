# Modelos y artefactos de Machine Learning

Este documento describe el **modelo oficial** del proyecto (la regresión logística del C2), la segmentación con K-Means, la comparación con otros algoritmos y el **formato exacto** de los artefactos que consume TypeScript.

Todas las cifras fueron reproducidas por `ml/scripts/exportar_artefactos.py` con Python 3.13 y scikit-learn 1.9.1. El script **verifica antes de escribir** que las cifras del C2 coincidan; si hay diferencia, se detiene y reporta el valor obtenido vs. el esperado.

---

## 1. Flujo completo

1. **Datos:** `01_Datos/SouthGermanCredit.asc` (South German Credit, UCI; 1 000 créditos). El script no usa internet; el notebook `ml/EF_Modelos_y_Exportacion.ipynb` solo usa la URL como respaldo si no existe el archivo local.
2. **Decodificación:** 15 variables categóricas se traducen de códigos a etiquetas en español con el diccionario oficial de UCI. La variable objetivo se invierte: `mal_pagador = 1` si el crédito no se pagó.
3. **Limpieza ética:** se excluyen `famges` (sexo/estado civil) y `gastarb` (trabajador extranjero).
4. **Categorías raras:** se agrupan las que tienen menos de 30 créditos:
   - `proposito`: `Negocio`, `Radio / TV`, `Vacaciones`, `Electrodomésticos` → `Poco frecuentes`.
   - `n_creditos_banco`: `4 a 5`, `6 o más` → `4 o más`.
   - `tipo_empleo`: `No calificado no residente / desempleado`, `No calificado residente` → `No calificado`.
5. **Split:** 70 % entrenamiento (700) / 30 % prueba (300), estratificado, `random_state=40129`.
6. **Preprocesamiento:** `ColumnTransformer` con `OneHotEncoder(handle_unknown='ignore')` para categóricas y `StandardScaler()` para numéricas.
7. **Validación:** `StratifiedKFold(n_splits=5, shuffle=True, random_state=40129)`.
8. **Umbral de negocio:** se elige entre 0,05 y 0,95 con pasos de 0,05 usando `cross_val_predict` **solo en entrenamiento** y minimizando `5·FN + 1·FP`. Resultado: **0,15**.
9. **Probabilidad sin trampa:** los 700 créditos de entrenamiento usan `p_cv` (validación cruzada) y los 300 de prueba usan `p_te` (modelo ajustado). Así se exportan los 1 000 créditos.
10. **Segmentación:** K-Means con `k=3` sobre `plazo_meses`, `log(monto_dm)` y `edad`, estandarizados.

---

## 2. Variables

### 2.1 Categóricas (15)

`estado_cuenta`, `historial_crediticio`, `proposito`, `ahorro`, `antiguedad_empleo`, `cuota_sobre_ingreso`, `otros_deudores`, `anios_residencia`, `patrimonio`, `otros_planes_pago`, `vivienda`, `n_creditos_banco`, `tipo_empleo`, `dependientes`, `telefono`.

### 2.2 Numéricas (3)

`plazo_meses`, `monto_dm`, `edad`.

### 2.3 Objetivo

`mal_pagador`: `1` = no pagó, `0` = pagó. Tasa general: **30 %** (300 de 1 000).

---

## 3. Modelo 1 · Regresión logística

### 3.1 Cómo funciona

La regresión logística calcula un **logit** lineal y lo convierte en probabilidad con la sigmoide:

```
logit = intercepto + Σ coeficiente[j] · valor_transformado[j]
p(mal_pagador = 1) = 1 / (1 + exp(-logit))
```

- Un **coeficiente positivo** aumenta el riesgo; uno negativo lo reduce.
- El **odds ratio** es `exp(coeficiente)`. Por ejemplo, un coeficiente de 1,01 corresponde aproximadamente a `exp(1,01) ≈ 2,75` veces las odds de no pago, manteniendo constantes las demás variables transformadas.
- Como se usan **todas las categorías one-hot sin eliminar una de referencia** y la regularización L2 resuelve la colinealidad, los odds ratios se interpretan con cautela: son efecto regularizado del indicador, no un contraste causal frente a una categoría base eliminada.
- Para un perfil nuevo, TypeScript debe reconstruir el vector de 60 columnas (`columnas` del JSON) en ese orden exacto, estandarizar las numéricas con `escalador`, aplicar los coeficientes y la sigmoide.

### 3.2 Hiperparámetros del modelo oficial

| Elemento | Valor |
|---|---|
| Estimador | `LogisticRegression(max_iter=3000)` |
| `penalty` | `l2` (por defecto) |
| `C` | `1.0` (por defecto, configuración C2) |
| `solver` | `lbfgs` (por defecto) |
| `class_weight` | `None` |
| Preprocesamiento | `OneHotEncoder(handle_unknown='ignore')` + `StandardScaler()` |
| CV | `StratifiedKFold(5, shuffle=True, random_state=40129)` |
| Umbral | `0,15` |
| Costos | `FN = 5`, `FP = 1` |

### 3.3 Métricas oficiales (C2)

| Métrica | Valor |
|---|---|
| AUC validación cruzada | **0,804 ± 0,037** (0,803887 ± 0,037230 sin redondear) |
| AUC prueba | **0,731** (0,730741) |
| Umbral elegido en entrenamiento | **0,15** |
| Matriz de confusión en prueba | **VN 107 · FP 103 · FN 18 · VP 72** |
| Recall (sensibilidad) | 0,800 → 72 de 90 malos pagadores detectados |
| Precisión | 0,411 |
| F1 | 0,543 |
| Exactitud | 0,597 |
| Costo de errores | 193 (`18·5 + 103·1`) |
| Costo si se aprueba a todos | 450 |
| Ahorro | 57,1 % |

Con el umbral estándar 0,50: VN 170 · FP 40 · FN 46 · VP 44, recall 0,489, precisión 0,524, costo 270. El umbral de costo sacrifica exactitud para frenar malos pagadores.

### 3.4 Bandas de riesgo

| Banda | Regla exacta | Créditos | Mal pago real |
|---|---|---:|---:|
| Bajo | `p <= 0,15` | 415 | 10,8 % |
| Medio | `0,15 < p <= 0,50` | 332 | 31,0 % |
| Alto | `p > 0,50` | 253 | 60,1 % |

> Nota para TypeScript: el notebook usa `pd.cut(p, [-0.01, 0.15, 0.50, 1.01])` con `right=True`. Por eso el límite pertenece a la banda **inferior**: exactamente 0,15 es Bajo y exactamente 0,50 es Medio. En la práctica las probabilidades exactas en el límite son raras, pero `golden_predicciones.csv` es la referencia autorizada.

---

## 4. Modelo 2 · K-Means

### 4.1 Cómo funciona

K-Means busca `k` centroides que minimizan la **inercia** o WCSS (suma de distancias al cuadrado de cada punto a su centroide). El **coeficiente de silueta** mide qué tan separados están los grupos: va de −1 a 1 y valores más altos son mejores.

- Variables: `plazo_meses`, `log_monto`, `edad`, estandarizadas con `StandardScaler()`.
- `log_monto = log(monto_dm)` controla la cola larga de montos.
- El codo de la inercia y la silueta máxima (0,349) coinciden en **k = 3**.
- Los nombres de negocio se asignan **después** de agrupar, ordenando los clusters por tasa real de mal pago: el de mayor riesgo es S1.

### 4.2 Hiperparámetros

| Parámetro | Valor |
|---|---|
| `n_clusters` | 3 |
| `n_init` | 10 |
| `init` | `k-means++` |
| `max_iter` | 300 |
| `random_state` | 40129 |

### 4.3 Segmentos

| Segmento | Créditos | Plazo medio | Monto medio | Edad media | Mal pago |
|---|---:|---:|---:|---:|---:|
| S1 · Créditos grandes y largos | 287 | 35 meses | 6 374 DM | 34 años | 40 % |
| S2 · Jóvenes con créditos pequeños | 516 | 15 meses | 1 922 DM | 30 años | 28 % |
| S3 · Adultos con créditos pequeños | 197 | 15 meses | 2 284 DM | 53 años | 20 % |

Inercia: **1360,517**. Silueta: **0,349**.

Para asignar un perfil nuevo: calcular `log(monto)`, estandarizar las tres variables con la `escalador` de `kmeans.json`, calcular la distancia euclidiana a cada uno de los 3 centroides y tomar el `segmento` del más cercano.

---

## 5. Comparación de algoritmos

Mismo split, mismo preprocesamiento, misma CV y umbral propio de mínimo costo elegido solo en entrenamiento.

| Modelo | AUC CV ± desv | AUC prueba | Umbral | Recall | Precisión | F1 | Exactitud | Costo |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| Regresión logística | 0,804 ± 0,037 | 0,731 | 0,15 | 0,800 | 0,411 | 0,543 | 0,597 | 193 |
| Árbol de decisión | 0,597 ± 0,035 | 0,587 | 0,05 | 0,489 | 0,400 | 0,440 | 0,627 | 296 |
| Random Forest | 0,799 ± 0,049 | 0,731 | 0,30 | 0,756 | 0,444 | 0,560 | 0,643 | 195 |
| Gradient Boosting | 0,787 ± 0,035 | 0,750 | 0,20 | 0,800 | 0,442 | 0,569 | 0,637 | 181 |

**Lectura en español sencillo:**

- El **árbol de decisión** es el más débil (AUC CV 0,597); memoriza reglas simples y pierde poder de ordenamiento.
- **Random Forest** iguala el AUC de prueba de la logística (0,731) y tiene mejor exactitud y F1, pero su umbral de costo es 0,30 y es mucho menos explicable: no da coeficientes ni odds ratios.
- **Gradient Boosting** tiene el AUC de prueba más alto (0,750 vs. 0,731) y el menor costo de prueba (181 vs. 193), con la misma sensibilidad (0,800). **Esto hay que decirlo tal cual:** en la prueba, Gradient Boosting fue mejor que la logística. Pero la elección del modelo se hizo con la **validación cruzada en entrenamiento** (AUC CV 0,804 de la logística vs. 0,787 de Gradient Boosting), no mirando la prueba: elegir por la prueba sería usarla dos veces y sobrestimar el resultado. Además, la diferencia de prueba (0,019 de AUC; 12 puntos de costo sobre 300 casos) es menor que la variación normal entre pliegues (± 0,035 a ± 0,037), así que con 1 000 datos no se puede afirmar que uno sea realmente mejor que el otro.
- La **regresión logística** se mantiene como modelo oficial porque: (1) ganó en la validación cruzada, que fue el criterio fijado antes de mirar la prueba; (2) da una probabilidad directa y calibrable (corrección de prior, sección 5.2 del plan); (3) permite explicar cada decisión con coeficientes y contribuciones que suman exactamente el logit (prueba `tests/explicacion.test.ts`); (4) se puede reentrenar y verificar en TypeScript dentro de la app (sección 6.1); y (5) es estable con solo 1 000 casos. El equipo puede cambiar a Gradient Boosting si con datos propios de la Caja la ganancia se confirma en validación cruzada y en una prueba independiente.

### 5.1 Hiperparámetros usados en la comparación

| Modelo | Hiperparámetros |
|---|---|
| Regresión logística | `penalty='l2'`, `C=1.0`, `solver='lbfgs'`, `max_iter=3000`, `class_weight=None` |
| Árbol de decisión | `criterion='gini'`, `max_depth=None`, `min_samples_leaf=1`, `class_weight=None`, `random_state=40129` |
| Random Forest | `n_estimators=300`, `criterion='gini'`, `max_depth=None`, `min_samples_leaf=1`, `class_weight=None`, `n_jobs=-1`, `random_state=40129` |
| Gradient Boosting | `n_estimators=100`, `learning_rate=0.1`, `max_depth=3`, `subsample=1.0`, `random_state=40129` |
| K-Means | `n_clusters=3`, `n_init=10`, `init='k-means++'`, `max_iter=300`, `random_state=40129` |

### 5.2 Búsqueda pequeña de `C` y `class_weight`

Se probaron `C ∈ {0,1; 1,0; 10,0}` y `class_weight ∈ {None, 'balanced'}` con la misma CV. Para cada combinación se calculó AUC y el mejor umbral por costo en entrenamiento.

| C | class_weight | AUC CV media | Umbral por costo | Costo CV mínimo | ¿Config C2? |
|---:|---|---:|---:|---:|---|
| 0,1 | None | 0,809 | 0,20 | 349 | No |
| 0,1 | balanced | 0,808 | 0,35 | 346 | No |
| 1,0 | None | 0,804 | 0,15 | 362 | **Sí** |
| 1,0 | balanced | 0,801 | 0,35 | 356 | No |
| 10,0 | None | 0,801 | 0,15 | 364 | No |
| 10,0 | balanced | 0,798 | 0,25 | 359 | No |

`C=0,1` obtiene un AUC CV ligeramente mayor, pero **por defecto se conserva la configuración del C2** (`C=1,0`, `class_weight=None`) para no cambiar las cifras ya presentadas. La búsqueda queda registrada para futura decisión del grupo.

### 5.3 Desbalance: umbral por costo vs. `class_weight='balanced'`

| Estrategia | Umbral | Recall | Precisión | F1 | Costo prueba |
|---|---:|---:|---:|---:|---:|
| C2: `class_weight=None` + umbral por costo | 0,15 | 0,800 | 0,411 | 0,543 | 193 |
| `balanced` + umbral 0,50 | 0,50 | 0,500 | 0,700 | 0,512 | 195 |
| `balanced` + umbral por costo | 0,35 | 0,778 | 0,435 | 0,558 | 191 |

`class_weight='balanced'` cambia los pesos de la función de pérdida y, con umbral 0,50, sube la precisión pero deja pasar la mitad de los malos pagadores. Ajustar el umbral con la matriz de costos es una palanca más directa: en este ejercicio ambas estrategias tienen costo muy parecido (191 vs. 193) y se mantiene la del C2 por consistencia.

---

## 6. Limitaciones

- Los datos son créditos de un banco alemán de **1973-1975**, en marcos alemanes, con **30 % de malos pagadores** (sobrerrepresentación). Las probabilidades sirven para **ordenar** riesgo, no para estimar la mora de Caja Huancayo.
- Con 1 000 filas, el AUC de prueba (0,731) y la desviación de la CV (±0,037) muestran incertidumbre; conviene reentrenar con datos propios de la Caja.
- La matriz de costos `FN=5, FP=1` es una suposición de negocio. Si el costo real cambia, hay que recalcular el umbral.
- El one-hot conserva **todas** las categorías; con L2 los coeficientes no son contrastes causales frente a una categoría base. Usarlos como explicación local es válido dentro del modelo, no como evidencia causal.
- K-Means usa solo tres variables numéricas; los nombres de segmentos se asignan **después** de ver la tasa de mal pago, por lo que el agrupamiento en sí no supervisó esa etiqueta.
- Se excluyeron `famges` y `gastarb` por ética; esa decisión puede quitar señal predictiva, pero evita discriminación por sexo/estado civil o nacionalidad.
- El límite de las bandas sigue `pd.cut(..., right=True)`; TypeScript debe replicar esa regla si quiere coincidencia exacta en los 1 000 casos.
- Detalle de borde (heredado del C2, no se cambia): una probabilidad **exactamente** 0,15 cae en la banda Bajo (`p <= 0,15`) pero el umbral de decisión la marca como riesgosa (`p >= 0,15`). En los 1 000 casos no ocurre ninguna probabilidad exactamente igual a 0,15, así que no afecta resultados; se documenta para que nadie lo tome como error nuevo.
- **Signos de los coeficientes vs. datos crudos:** en 32 de 35 categorías con tasa de mal pago claramente distinta del 30 %, el signo del coeficiente coincide con la tasa cruda. Las 3 excepciones (`Recapacitación`, `≥ 7 años` de empleo y `Gerente / independiente / alta calificación`) son efectos de ajustar por las demás variables (por ejemplo, esos perfiles piden montos y plazos mayores, que ya suben el riesgo por su cuenta). Las tres numéricas tienen el signo esperado: más plazo y más monto suben el riesgo; más edad lo baja.

## 6.1 Capa 3 · Reentrenamiento en TypeScript

La app incluye un entrenador de regresión logística L2 en TypeScript (`lib/ml/entrenar.ts`, método de Newton-Raphson, `C = 1`), para demostrar que el sistema puede reentrenarse cuando lleguen datos reales.

**Prueba de equivalencia con scikit-learn** (`tests/entrenar.test.ts`, plan 5.4): con la **misma partición** del C2 (columna `conjunto` del golden: 700 / 300), el entrenador de TypeScript da:

| Resultado | scikit-learn (C2) | TypeScript |
|---|---:|---:|
| AUC de prueba | 0,731 | 0,731 (diferencia < 0,01) |
| Matriz con umbral 0,15 | 107 / 103 / 18 / 72 | 107 / 103 / 18 / 72 |
| Coeficientes | — | diferencia máxima ≈ 0,005 |

La pequeña diferencia de coeficientes se debe a que scikit-learn (L-BFGS) se detiene con tolerancia 1e-4, mientras que Newton llega al óptimo exacto; el ordenamiento y las decisiones son idénticos.

**Botón «Reentrenar con la cartera actual»** (`/admin/modelos`): entrena con los préstamos de la **cartera simulada** (una fila por préstamo con al menos una cuota vencida a la fecha; mismas 18 variables; objetivo = el préstamo llegó a más de 30 días de atraso; partición 70/30 estratificada con la semilla). Muestra lado a lado las métricas oficiales UCI y las del reentrenado. Texto obligatorio: *«Prueba de consistencia sobre datos simulados. No mide precisión real. Demuestra que el sistema puede reentrenarse cuando lleguen datos reales de la Caja.»* El modelo reentrenado se guarda en la tabla `modelos` como `reentrenado_simulado`, inactivo; **nunca** sobrescribe `ml/artifacts` y las predicciones siguen usando el modelo oficial.

---

## 7. Formato exacto de los artefactos

Todos los JSON se escriben en **UTF-8 sin BOM**, con punto decimal, `indent=2` y una línea final. Los números son `float` de JavaScript/JSON (no cadenas). Los arrays conservan el orden indicado.

### 7.1 `ml/artifacts/logistica.json`

```ts
type Logistica = {
  version: 1;                              // number
  features_categoricas: string[];          // 15 nombres, en orden de entrada al OneHotEncoder
  features_numericas: string[];            // ["plazo_meses", "monto_dm", "edad"]
  categorias_por_feature: Record<string, string[]>;
  // 15 claves, una por categórica, en el mismo orden que features_categoricas.
  // Cada valor es la lista de categorías en el orden de OneHotEncoder.categories_
  // (después de agrupar raras). Estas listas son la fuente de las columnas one-hot.

  columnas: string[];                      // 60 nombres EN ORDEN EXACTO
  // = para cada categórica, `${feature}_${categoria}` en orden; luego las 3 numéricas.
  // Sin prefijos 'categoricas__' ni 'numericas__'.
  // Ejemplo: "estado_cuenta_Sin cuenta corriente", ..., "plazo_meses", "monto_dm", "edad"

  escalador: {
    media: Record<string, number>;         // claves: plazo_meses, monto_dm, edad
    escala: Record<string, number>;        // mismas claves; scale_ del StandardScaler
  };
  coeficientes: number[];                  // 60 valores, alineados con columnas
  intercepto: number;                      // intercept_[0]
  umbral: number;                          // 0.15
  bandas: { bajo_max: number; medio_max: number }; // {0.15, 0.5}
  costo_fn: number;                        // 5
  costo_fp: number;                        // 1
  etiquetas: Record<string, string>;       // MISMAS 60 claves que columnas
  metricas: Record<string, unknown>;       // detalle abajo
};
```

`metricas` contiene: `fuente`, `semilla`, `modelo`, `auc_cv_media`, `auc_cv_desv`, `auc_prueba`, `matriz_confusion` (con `umbral`, `exactitud`, `precision`, `recall`, `f1`, `VN`, `FP`, `FN`, `VP`, `costo`), `metricas_umbral_0_5`, `costo_aprobar_a_todos`, `ahorro_costo_vs_aprobar_todos`, `bandas_detalle`, `categorias_originales_por_feature`, `odds_ratio`, `exclusiones_eticas`, `regla_probabilidad` y `regla_bandas_exacta`.

`categorias_originales_por_feature` se conserva **dentro de `metricas`** porque el esquema acordado para el nivel superior no incluye esa clave; sirve para reconstruir o remuestrear perfiles UCI con las categorías previas a la agrupación de raras.

**Cálculo en TypeScript:**

```ts
const zNumerica = (valor - escalador.media[nombre]) / escalador.escala[nombre];
const logit = intercepto + coeficientes.reduce((s, c, i) => s + c * vector[i], 0);
const p = 1 / (1 + Math.exp(-logit));
const banda = p <= bandas.bajo_max ? 'Bajo'
            : p <= bandas.medio_max ? 'Medio'
            : 'Alto';
```

### 7.2 `ml/artifacts/kmeans.json`

```ts
type KMeansArtefacto = {
  version: 1;
  features: string[];                      // ["plazo_meses", "log_monto", "edad"]
  escalador: {
    media: Record<string, number>;         // 3 claves = features
    escala: Record<string, number>;        // 3 claves = features
  };
  centroides_nombrados: Array<{
    segmento: string;                      // "S1 · Créditos grandes y largos", etc.
    centroide: number[];                   // 3 valores, en el orden de features
  }>;
  silueta: number;                         // 0.34914589918650535
  inercia: number;                         // 1360.5168815625318
};
```

Los centroides están en el **espacio estandarizado**. No se guardan los `cluster` numerados: el consumo debe usar directamente `segmento`. El orden del array es S1, S2, S3.

### 7.3 `ml/artifacts/perfiles_uci.json`

```ts
type PerfilUCI = {
  id_credito: number;                      // 1..1000
  estado_cuenta: string;
  historial_crediticio: string;
  proposito: string;
  ahorro: string;
  antiguedad_empleo: string;
  cuota_sobre_ingreso: string;
  otros_deudores: string;
  anios_residencia: string;
  patrimonio: string;
  otros_planes_pago: string;
  vivienda: string;
  n_creditos_banco: string;
  tipo_empleo: string;
  dependientes: string;
  telefono: string;
  plazo_meses: number;
  monto_dm: number;
  edad: number;
  mal_pagador: 0 | 1;
};
type PerfilesUCI = PerfilUCI[];             // exactamente 1000 objetos
```

Sirve para remuestrear perfiles reales en el generador simulado.

### 7.4 `ml/artifacts/metricas_oficiales.json`

```ts
type MetricasOficiales = {
  version: 1;
  fuente: string;
  semilla: number;                         // 40129
  dataset: string;
  tasa_general_mal_pago: number;           // 0.3
  n_entrenamiento: number;                 // 700
  n_prueba: number;                        // 300
  costos: { FN: number; FP: number; definicion: string };
  oficiales: {
    auc_cv_media: number;
    auc_cv_desv: number;
    auc_cv_pliegues: number[];             // 5 valores
    auc_prueba: number;
    umbral: number;
    matriz_confusion: Record<string, number | string | undefined>; // VN, FP, FN, VP, métricas
    metricas_umbral_0_5: Record<string, number>;
    costo_aprobar_a_todos: number;
    ahorro_costo_vs_aprobar_todos: number;
    bandas: Record<'Bajo' | 'Medio' | 'Alto', {
      creditos: number;
      tasa_real_mal_pago: number;
      prob_media: number;
    }>;
    kmeans: {
      creditos_por_segmento: Record<string, number>;
      tasa_mal_pago_por_segmento: Record<string, number>;
      inercia_wcss: number;
      silueta_k3: number;
    };
    verificacion: Record<string, unknown>; // cifras redondeadas que se validaron
  };
  comparacion_algoritmos: Array<{
    modelo: string;
    hiperparametros: Record<string, unknown>;
    auc_cv_media: number;
    auc_cv_desv: number;
    auc_cv_pliegues: number[];
    auc_prueba: number;
    umbral_elegido_entrenamiento: number;
    costo_cv_en_umbral: number;
    costo_cv_por_umbral: number[];
    umbral: number;
    exactitud: number;
    precision: number;
    recall: number;
    f1: number;
    VN: number; FP: number; FN: number; VP: number;
    costo: number;
  }>;
  hiperparametros: {
    preprocesamiento: Record<string, string>;
    validacion: Record<string, unknown>;
    modelos: Record<string, Record<string, unknown>>;
    kmeans: Record<string, unknown>;
  };
  busqueda_C_class_weight: Array<{
    C: number;
    class_weight: string;                  // "None" o "balanced"
    auc_cv_media: number;
    auc_cv_desv: number;
    umbral_costo_cv: number;
    costo_cv_min: number;
    configuracion_c2: boolean;
  }>;
  configuracion_por_defecto: string;
  desbalance: Array<Record<string, unknown>>;
  interpretacion: string;
};
```

### 7.5 `ml/golden/golden_predicciones.csv`

Columnas, **en este orden exacto**:

1. `id_credito` (entero)
2. Las 15 categóricas, en el orden de `features_categoricas`
3. `plazo_meses`, `monto_dm`, `edad` (enteros)
4. `prob` (float con 12 decimales, punto decimal): `p_cv` en entrenamiento y `p_te` en prueba
5. `prob_modelo_final` (float): probabilidad del **modelo final** ajustado con los 700 de entrenamiento, para los 1 000 créditos (auditoría A3, H-07)
6. `banda` (`Bajo` | `Medio` | `Alto`)
7. `segmento` (uno de los tres nombres S1/S2/S3)
8. `conjunto` (`Entrenamiento` | `Prueba`)
9. `mal_pagador` (0 | 1)

En total, 25 columnas.

1 000 filas, UTF-8 sin BOM, separador de coma, `lineterminator='\n'`.

La fila contiene el perfil completo, así que la prueba golden de TypeScript (`tests/golden.test.ts`) reconstruye la probabilidad desde la propia fila y la compara con `prob_modelo_final` en los **1 000** créditos con error < 1e-6. `prob` solo coincide con el modelo final en los 300 de prueba: en los 700 de entrenamiento es `p_cv`, que viene de los modelos de cada pliegue y por eso no se puede reproducir con los coeficientes finales (es lo correcto para no evaluar con trampa).

---

## 8. IA generativa

La IA generativa es una **segunda opinión opcional**. Nunca cambia la decisión ni el estado de una solicitud: eso lo hacen el modelo oficial (ML) y el analista. Si no hay proveedor, el sistema sigue funcionando con el ML y muestra «IA generativa no disponible».

### 8.1 Proveedores y modelos (verificados el 2026-11-30, auditoría A6)

| Proveedor | Papel | Modelo por defecto (`.env`) | Límite gratuito | Fuente |
|---|---|---|---|---|
| OpenRouter | Principal | `google/gemma-4-31b-it:free` y, de respaldo dentro de OpenRouter, `google/gemma-4-26b-a4b-it:free` (parámetro `models`) | Modelos `:free`: **20 pedidos/minuto y 50 pedidos/día** sin créditos comprados (1 000/día con ≥ 10 créditos) | openrouter.ai/docs/api-reference/limits y openrouter.ai/api/v1/models |
| Google Gemini | Respaldo | `gemini-3.5-flash-lite` (gratuito, sin fecha de apagado) | Depende del modelo y del proyecto; **solo se ve en AI Studio** (la página oficial ya no publica la tabla). La app usa un tope interno de 100/día | ai.google.dev/gemini-api/docs/rate-limits, /pricing y /deprecations |

Los modelos anteriores ya no funcionaban:
- `deepseek/deepseek-r1-0528:free` salió del catálogo de OpenRouter, que hoy tiene 10 modelos `:free`.
- `gemini-2.0-flash` se apagó el 1-jun-2026.

En el plan gratuito de Gemini, Google puede usar el contenido para mejorar sus productos. Es aceptable porque los datos son simulados (plan 5.6). Los catálogos gratuitos cambian seguido: los modelos se cambian en `OPENROUTER_MODEL` (varios separados por coma) y `GEMINI_MODEL`, sin tocar el código.

### 8.2 Robustez (probada en `tests/ia-robustez.test.ts`)

- **Respaldo:** OpenRouter → Gemini en la opinión, el resumen y el chat. Hasta A6, la opinión solo probaba el primer proveedor.
- **Tiempo y reintentos:** cada pedido espera como máximo 12 s y se reintenta una vez si el error es 429, 5xx o de red. Un 401 o 404 no se reintenta.
- **JSON:** se pide JSON directo (`response_format` y `responseMimeType`) y se valida con un esquema. Si la respuesta es inválida, se descarta y no se guarda.
- **Caché:** la misma opinión no se vuelve a pedir el mismo día.
- **Cupo:** cada pedido real queda en la bitácora. El admin ve el cupo usado hoy por proveedor, y un proveedor agotado se salta para no recibir errores 429.
- **Modo demo:** si hoy no hay clave o cupo, o el proveedor falla, se muestra la **última opinión válida guardada**, con su fecha. Nunca se inventa una.
- **Topes diarios (A5):** 40 consultas por usuario y 150 para toda la demo.

### 8.3 Evaluación del LLM frente a la regresión logística

- **Método** (`lib/llm/evaluacion.ts`, probado con un proveedor simulado en `tests/ia-evaluacion.test.ts`):
  - Se toma una muestra **estratificada** de los 300 créditos de **prueba** del C2: por defecto 60, con 18 malos, como en la prueba (30 %).
  - Se piden en **lotes de 10** casos por pedido: 6 pedidos en total.
  - El LLM y la logística (umbral 0,15) se comparan en **los mismos casos** con AUC, exactitud, recall, precisión, costo (5·FN + FP) y % de acuerdo.
- **Calidad:** 10 casos (3 Bajo, 4 Medio, 3 Alto). Se revisa que vengan veredicto, probabilidad, confianza, 3 factores y explicación en español, y que «coincide con el ML» esté bien calculado.
- **Resultados (2026-12-02, `ml/evaluacion/llm_vs_logistica.json`):**
  - Muestra: 60 de los 300 créditos de prueba del C2 (18 malos), estratificada con semilla 40129. Se pidieron en 6 lotes de 10 y **no falló ninguno**.
  - Respondió **Gemini (`gemini-3.5-flash-lite`)**: los modelos gratuitos de OpenRouter estaban saturados (429) y entró el respaldo.

  | Métrica (mismos 60 casos) | IA generativa | Regresión logística (umbral 0,15) |
  |---|---:|---:|
  | AUC | 0,667 | **0,820** |
  | Recall (malos detectados) | 44,4 % (8 de 18) | **88,9 %** (16 de 18) |
  | Precisión | 0,421 | 0,457 |
  | Exactitud | 0,650 | 0,650 |
  | Costo de errores (5·FN + FP) | 61 | **29** |
  | Acuerdo IA ↔ logística | 63,3 % | |

  - **Calidad (10 casos: 3 Bajo, 4 Medio, 3 Alto):** los 10 trajeron veredicto, probabilidad, confianza, 3 factores y una explicación en español. Coincidieron con el ML en 5 de 10: en los 4 casos de banda Media la IA dijo «paga», donde el ML pide revisión.
  - **Lectura:** la IA es **más permisiva**. Deja pasar el doble de malos pagadores y su costo duplica al de la logística. Esto respalda con números que el modelo principal es la logística y la IA es solo una segunda opinión que explica en lenguaje natural.
  - La AUC de la logística en esta muestra (0,820) es mayor que en las 300 filas de prueba (0,731) por variación de muestra; la comparación es justa porque ambos modelos se miden en los **mismos** 60 casos.
- **Para repetirla:** `$env:RS_EVALUAR_LLM = "1"; npx vitest run tests/auditoria/evaluar_llm.test.ts`. Desde A12 tiene el mismo respaldo OpenRouter → Gemini que la app y deja 4,5 s entre pedidos para respetar el límite por minuto.
- **Cómo leerlo:** la logística se entrenó con esos datos y el LLM no. Si el LLM queda por debajo, eso respalda usarlo solo como segunda opinión. Si coincide mucho, aporta poco más que el ML.

### 8.4 Opiniones guardadas para la sustentación

Con una clave configurada, este comando guarda opiniones de las solicitudes del cliente demo, de las pendientes y de cada banda en la base:

```powershell
$env:RS_PRECALCULAR_OPINIONES = "1"; npx vitest run tests/auditoria/precalcular_opiniones.test.ts
```

Después, el modo demo las muestra aunque en la sustentación no haya cupo.

**Hecho el 2026-12-02:** se guardaron 9 de 10 opiniones (bandas Baja, Media y Alta, incluidas las 2 solicitudes del cliente demo). En total quedan 11 opiniones válidas en 9 solicitudes, todas de Gemini, con 72,7 % de coincidencia con el ML.

---

## 9. Cómo reproducir

```powershell
python -m pip install --user scikit-learn pandas numpy
python ml/scripts/exportar_artefactos.py
```

En Colab: abrir `ml/EF_Modelos_y_Exportacion.ipynb`, ejecutar todas las celdas y descargar los cinco archivos con la última celda. El notebook detecta el dataset local; si no está, usa la URL del C2. El script de exportación siempre prefiere el archivo local.
