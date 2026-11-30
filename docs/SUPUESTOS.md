# Supuestos documentados — Fase 1

**Fecha de consulta:** 2026-11-29  
**Finalidad:** registrar todo valor que el generador y la interfaz necesitan pero que **no aparece en las fuentes originales** revisadas en [`FUENTES.md`](FUENTES.md). Ninguno de estos valores se presenta como dato real.

**Cómo se lee la tabla**

- **Valor:** el que queda cargado hoy en `config/parametros.json`.
- **Justificación:** por qué es un valor razonable y qué ancla real se usó.
- **Dónde se usa:** ruta exacta dentro de `config/parametros.json` y/o módulo del sistema.
- **Cómo se desactiva:** acción concreta para reemplazarlo por un dato verificado o para neutralizar su efecto. En todos los casos: editar el JSON, aumentar `version`, documentar el cambio en este archivo y volver a ejecutar las pruebas de consistencia.

---

## 1. Supuestos de catálogo y mezcla

| ID | Supuesto | Valor | Justificación | Dónde se usa | Cómo se desactiva |
|---|---|---|---|---|---|
| S-01 | Remapeo de los segmentos fuera del catálogo | Medianas + Grandes → **Pequeña empresa** (0,41 % + 0,38 % = 0,79 % de la cartera real) | La Memoria 2025 publica seis segmentos que suman 100 %, pero el plan §2 solo genera cuatro productos. En lugar de perder el 0,79 %, se reasigna al segmento empresarial más cercano. | `productos.remapeo_fuera_catalogo`; muestreo de `productos.mezcla_pct` en el generador | Poner `productos.remapeo_fuera_catalogo.valor` en `"descartar"` y descartar esas filas al muestrear (la mezcla generada sumará 99,21 %). O ampliar el catálogo a seis productos. |
| S-02 | Monto mínimo y máximo · Pequeña empresa | S/ **1 000** – S/ **200 000** | No hay montos publicados para este segmento (la ficha dice «según capacidad de pago»). El mínimo es un ticket pequeño de microfinanzas; el máximo queda holgadamente por encima del ticket promedio real de S/ 14 124 y del tope de Credihogar (S/ 90 000), porque la pequeña empresa concentra el 63,76 % del saldo. | `productos.catalogo[id=pequena_empresa].monto_soles` | Sustituir por el rango del tarifario de créditos empresariales si la Caja publica topes, o fijar `min = max = 14124` para neutralizar la dispersión. |
| S-03 | Plazo mínimo y máximo · Pequeña empresa | **1 – 60 meses** | Sin plazo publicado en la ficha. 60 meses es el máximo confirmado para crédito de consumo (ficha general), usado como techo prudente para capital de trabajo. | `productos.catalogo[id=pequena_empresa].plazo_meses` | Reemplazar por el plazo contractual vigente en `con firmas CONTRATO DE CREDITO.pdf` (V13) si se extrae la cláusula correspondiente. |
| S-04 | Monto mínimo y máximo · Microempresa | S/ **500** – S/ **30 000** | No hay cifras publicadas. Rango típico de microcrédito, anclado al ticket promedio real (S/ 14 124) y al hecho de que la microempresa es el 11,13 % del saldo pero el 37,95 % de los clientes (ticket menor al promedio). | `productos.catalogo[id=microempresa].monto_soles` | Igual que S-02. |
| S-05 | Plazo mínimo y máximo · Microempresa | **1 – 36 meses** | Sin plazo publicado. Plazo más corto que pequeña empresa por tratarse de financiamiento de corto plazo; congruente con la regla del plan §5.2 de que frecuencias cortas llevan plazos cortos. | `productos.catalogo[id=microempresa].plazo_meses` | Igual que S-03. |
| S-06 | Monto mínimo · Consumo | S/ **500** | El máximo S/ 90 000 **sí es real** (CREDIHOGAR), pero no hay mínimo publicado. 500 soles evita cuotas microscópicas en frecuencias diarias/semanales. | `productos.catalogo[id=consumo].monto_soles.min` | Fijar en `0` o en el mínimo del tarifario si se publica. |
| S-07 | Plazo mínimo · Consumo | **1 mes** | El máximo 60 meses **sí es real** (ficha general de Consumo y de Personales); el mínimo no se publica. | `productos.catalogo[id=consumo].plazo_meses.min` | Fijar en el plazo mínimo contractual que indique el Contrato de Crédito V13. |
| S-08 | Plazo mínimo y máximo · Hipotecario | **12 – 240 meses** | Ni el tarifario V18 ni las páginas de Mi Vivienda/Credicasa publican plazos. 20 años es un plazo habitual de financiamiento de vivienda en el Perú; se declara explícitamente como supuesto. | `productos.catalogo[id=hipotecario].plazo_meses` | Reemplazar por el plazo del contrato hipotecario de la Caja cuando se consulte. |
| S-09 | Monto mínimo y máximo · Hipotecario | S/ **20 000** – S/ **500 000** | Sin montos publicados. El mínimo excluye créditos hipotecarios simbólicos; el máximo es un límite de prototipo, no un dato de mercado. | `productos.catalogo[id=hipotecario].monto_soles` | Igual que S-02. |
| S-10 | Matriz producto × frecuencia y plazos cortos | Los cuatro productos admiten Mensual/Quincenal/Semanal/Diaria; tope **3 meses** para Diaria y **12 meses** para Semanal | El tarifario V18 dice «según cronograma de pagos a solicitud del cliente» (sin restricción) y solo CREDIHOGAR declara «mensual». Las cuatro frecuencias son decisión del grupo (plan §2) y los topes cortos siguen la regla del §5.2 punto 9 para controlar el volumen de filas. | `frecuencias.por_producto`; `frecuencias.plazos_cortos_meses`; `frecuencias.confirmado_por_fuente` guarda lo único real («Mensual») | Reducir `frecuencias.permitidas_global.valor` a `["Mensual"]` y dejar `por_producto` solo con Mensual; el generador deja de producir cuotas diarias/semanales. |

## 2. Supuestos de traducción al Perú y billetera

| ID | Supuesto | Valor | Justificación | Dónde se usa | Cómo se desactiva |
|---|---|---|---|---|---|
| S-11 | Región del cliente simulado | **Junín** por defecto | El plan §5.2 pide región supuesta. Junín es la sede histórica de la Caja; la Memoria 2025 confirma 25 regiones de atención, pero no publica distribución de clientes. | `simulacion.region_por_defecto` | Sustituir por una distribución ponderada con datos internos reales; mientras tanto se puede fijar `"Lima"` para probar otro escenario. |
| S-12 | Ingresos, egresos y recargas | Ingresos S/ **1 500 – 12 000**/mes; egresos **35 % – 65 %** del ingreso; recarga media S/ **250** | No hay datos de clientes (secreto bancario, plan §1.4). El ingreso mínimo real S/ 900 corresponde solo al subproducto Convenio y se usa como piso de referencia; el rango permite que la cuota sea asumible sin que la billetera quede siempre con saldo. | `simulacion.ingresos_mensuales_soles`; `simulacion.egresos_ratio_ingresos`; `simulacion.recarga_media_soles` | Fijar egresos en `0` y recargas en `0` para aislar el efecto de los pagos; o cargar parámetros de una encuesta real. |
| S-13 | Distribución de montos en soles | Log-normal truncada entre `min` y `max` de cada producto, con media anclada al ticket real S/ **14 124** | El plan §5.2 exige pasar del percentil del monto UCI (DM) a soles sin «convertir» monedas. Una log-normal evita montos negativos y concentra valores cerca del ticket real. | `simulacion.distribucion_montos` | Cambiar por uniforme o por una distribución empírica de montos reales; el ticket real se mantiene como control. |
| S-14 | TEA aplicada en cronogramas | **Punto medio** del rango real de TEA del producto | El tarifario V18 dice que la tasa se fija al evaluar el perfil de riesgo; no hay regla pública de cómo se reparte dentro del rango. El punto medio es neutral y reproducible. | `simulacion.tasa_usada_en_cronograma`; se lee de `productos.catalogo[].tea_anual_pct` | Sustituir por muestreo triangular/Beta dentro del rango real, o por la TEA de un subproducto concreto. |
| S-15 | Vigencia del tarifario para 2025 | Aplicar **V18 (01-nov-2026)** a toda la serie simulada desde 2025 | Se encontraron las versiones V17 (2026-05-01) y V18 (2026-11-01), pero no un tarifario 2025 con rangos completos. Usar el vigente al momento de la consulta mantiene una sola fuente verificable. | `simulacion.tarifario_para_anios_2025_2026` | Cargar el tarifario 2025 cuando se localice y versionarlo como V15/V16; recalcular cronogramas. |

## 3. Supuestos de calibración y comportamiento

| ID | Supuesto | Valor | Justificación | Dónde se usa | Cómo se desactiva |
|---|---|---|---|---|---|
| S-16 | Probabilidad objetivo de calibración π' | **0,044** (4,4 %) | Parámetro ajustable del administrador (plan §5.2 punto 4). Se elige como redondeo de la mora real de jun-2026 (4,44 %, verificada en PCR) para que la mora simulada arranque cerca de la real. **No es una tasa oficial de la Caja.** | `calibration.pi_objetivo`, usada por `calibrar(prob, pi_origen=0.30, pi_objetivo)` | Fijar `pi_objetivo = pi_origen = 0.30` desactiva la corrección de priors: `prob_calibrada = prob_riesgo_bruta`. |
| S-17 | Probabilidad de atraso corto (pagadores) | Mensual **0,02**; Quincenal **0,01**; Semanal **0,005**; Diaria **0,002** | El plan §5.2 punto 5 dice que los pagadores pueden atrasarse ocasionalmente, sin dar cifras. Se supone menor probabilidad cuanto más frecuente el pago, para no inflar la mora con atrasos de uno o dos días. | `simulacion.atraso_corto_prob_por_frecuencia` | Poner todos los valores en `0`: los pagadores pagan siempre en fecha y el atraso simulado depende solo del destino latente. |
| S-18 | Efecto del recordatorio preventivo | Reduce en **15 %** la probabilidad de impago de la cuota siguiente | El plan prevé recordatorios simulados, pero no publica su efectividad. 15 % es un efecto moderado, suficiente para que el panel de analista muestre una comparación antes/después sin prometer resultado real. | `simulacion.recordatorio_reduce_prob_imago_pct` | Fijar en `0`: el recordatorio se registra en la bitácora pero no altera la probabilidad. |
| S-19 | Definición operativa del ratio de mora simulado | Razón = saldo (capital pendiente, incluidas cuotas futuras) de los préstamos con **alguna cuota con más de 30 días de atraso** / saldo total vigente, calculada con lo conocido a cada fecha (plan 4.3). Corregido en la auditoría A1 (H-21): la fórmula anterior solo daba 0 % o 100 % | La definición SBS (cartera atrasada = vencidos + cobranza judicial, con umbrales de 15/30/90 días) no se puede replicar con datos simulados sin más supuestos. Ver explicación completa en [`FUENTES.md`, sección 3](FUENTES.md#3-definición-sbs-de-cartera-atrasada-por-tipo-de-crédito-y-qué-simplificamos). | `simulacion.definicion_mora_simulada`; KPI `kpi_diario` | Implementar los umbrales SBS por tipo (15/30/30-90 días) y la cuenta 1406; mientras tanto, rotular el KPI como «simulado, no comparable». |
| S-20 | Meta de mora ≤ 4,0 % | **4,0 %**, comparador `<=` | El plan §1.3 la rotula explícitamente «Propuesta del grupo (no es de la Caja)». Se conserva como objetivo del prototipo. | `meta_mora.valor_pct`; banner y KPI de decisiones | Cambiar el valor por la meta institucional real cuando se disponga de ella; el comparador y las alertas se recalculan solos. |

## 4. Decisiones del grupo (no son supuestos de dato, pero también son configurables)

Estos valores **no se inventaron**: están escritos en el plan maestro. Se listan aparte para que nadie los confunda con cifras externas verificadas.

| Valor | Origen documental | Ruta en `config/parametros.json` | Cómo cambiarlo |
|---|---|---|---|
| Cartera simulada desde `2025-01-01` | Plan §2, fila «Fechas» | `fecha_inicio` | Editar la fecha; el proceso de puesta al día recalcula desde la nueva fecha. |
| Zona horaria `America/Lima` | Plan §2, fila «Fechas» | `zona_horaria` | Editar el identificador IANA; usar siempre la misma zona en fechas de vencimiento y `kpi_diario`. |
| π (prior UCI) = **0,30** | UCI South German Credit: 300 malos de 1 000 ([FUENTES.md, fila 34](FUENTES.md#1-datos-reales-y-derivados)) | `calibration.pi_origen` | Solo cambiar si se cambia el dataset base. |
| Entre **1 y 3** créditos por cliente | Plan §5.2 punto 7 | `simulacion.n_creditos_por_cliente` | Ajustar `min`/`max` y regenerar el historial. |
| Semilla **40129** | Plan §5.1 (semilla del C2) | `simulacion.semilla` | Cambiar la semilla invalida `golden_predicciones.csv`; documentar y regenerar artefactos. |
| Frecuencias globales Mensual / Quincenal / Semanal / Diaria | Plan §2, fila «Frecuencias» | `frecuencias.permitidas_global` | Ver S-10. |

## 5. Orden recomendado para sustituir supuestos por reales

1. **S-15 y S-14:** localizar el tarifario 2025 y la regla interna de asignación de TEA (impacta todos los cronogramas).
2. **S-02 a S-09:** obtener topes y plazos por subproducto del contrato de crédito V13 o del tarifario interno.
3. **S-10:** pedir la matriz producto × periodicidad que usa el motor de originación.
4. **S-19:** implementar los umbrales SBS por tipo y comparar contra el 3,79 % / 4,44 % publicados.
5. **S-16 a S-18:** calibrar π', atrasos cortos y efecto del recordatorio con datos internos anteriores al despliegue.

> Mantener este orden evita recalcular dos veces los mismos artefactos: primero lo que define la cuota, después lo que define cuándo se considera vencida.
