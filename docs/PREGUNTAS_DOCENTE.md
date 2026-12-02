# Preguntas probables del docente · RiesgoScore Huancayo

> **Prototipo académico · Universidad Continental · Datos simulados · No es un canal oficial de Caja Huancayo.**

25 preguntas técnicas y de negocio con una respuesta corta para decir en voz alta. En **Dónde mostrarlo** está la pantalla o el documento que sirve de evidencia. Todas las cifras salen de `docs/MODELOS.md`, `docs/KPIS.md` y `docs/FUENTES.md`.

**Versión publicada:** https://riesgoscore-huancayo.vercel.app. En `/login` hay botones para entrar a cada rol sin escribir contraseña.

---

## A. Problema y negocio

**1. ¿Qué problema resuelve el sistema y cómo lo cuantifican?**

La Caja necesita prestar rápido sin aumentar la mora.
- La mora real es **4,44 %** (PCR, jun-2026) y el grupo propone una meta de **≤ 4,0 %**.
- Con el modelo, el costo de errores en la prueba baja de **450** (aprobar a todos) a **193**: un **ahorro de 57,1 %**.
- La «aprobación ágil» (banda Baja) es **41,5 %**, con meta ≥ 40 %.

*Dónde mostrarlo:* portada `/`, `/analista` (KPIs con meta), `docs/KPIS.md`.

**2. ¿Qué datos son reales y cuáles simulados?**

- **Reales:** las cifras públicas de la Caja (SMV, PCR, SBS, BCRP) y el dataset UCI con el que se entrenó el modelo.
- **Simulados:** los clientes, billeteras, préstamos y pagos de la app.
- **Supuestos (S-01 a S-27):** los parámetros que no tienen fuente pública.

Todo está rotulado en pantalla.

*Dónde mostrarlo:* `/fuentes`, `docs/FUENTES.md`, `docs/SUPUESTOS.md`.

**3. ¿Por qué usaron datos simulados y no datos de la Caja?**

Porque los datos de clientes de una entidad financiera son confidenciales y no son públicos. El modelo se entrenó con datos **reales** de crédito (UCI South German Credit, 1 000 casos). La cartera simulada solo sirve para demostrar el **flujo completo**: solicitar, decidir, cobrar, medir KPIs y exportar a Power BI.

## B. El modelo y el algoritmo (criterio 5)

**4. ¿Por qué regresión logística y no Random Forest, Gradient Boosting o un árbol?**

Se compararon los 4 con los mismos datos, la misma partición y la misma validación cruzada (VC):

| Modelo | AUC VC | AUC prueba | Costo en prueba |
|---|---|---|---|
| Logística | **0,804** | 0,731 | 193 |
| Random Forest | 0,799 | 0,731 | 195 |
| Gradient Boosting | 0,787 | **0,750** | **181** |
| Árbol | 0,597 | 0,587 | 296 |

Lo honesto: **Gradient Boosting fue mejor en la prueba**. Pero la regla fijada antes era elegir por la validación cruzada (si se elige mirando la prueba, se usa dos veces y el resultado se infla). Además, la diferencia (0,019) es menor que la variación normal entre pliegues (± 0,037). La logística también:
- da una probabilidad que se puede calibrar;
- explica cada decisión con sus coeficientes;
- se reentrena dentro de la app en TypeScript;
- es estable con pocos datos.

*Dónde mostrarlo:* `/admin/modelos` (tabla de comparación), `docs/MODELOS.md` §5.

**5. ¿Qué variables usa el modelo y por qué excluyeron algunas?**

Usa 18 variables:
- **15 categóricas:** estado de la cuenta, historial de crédito, propósito, ahorro, empleo, vivienda, etc.;
- **3 numéricas:** plazo, monto y edad.

Se **excluyeron por ética** el sexo/estado civil (`famges`) y la condición de trabajador extranjero (`gastarb`), para no discriminar, aunque eso pueda quitar algo de poder predictivo.

*Dónde mostrarlo:* `docs/MODELOS.md` §2, ficha del cliente (perfil UCI de 15 atributos).

**6. ¿Cómo se entrenó y con qué hiperparámetros?**

- **Partición:** 70/30 estratificada (700 de entrenamiento y 300 de prueba), con validación cruzada estratificada de 5 pliegues y semilla 40129.
- **Modelo:** `LogisticRegression` con L2, `C = 1`, solver `lbfgs`, `max_iter = 3000` y `class_weight = None`.
- **Preparación:** one-hot para las categóricas y estandarización para las numéricas.
- **Búsqueda:** se probaron `C` ∈ {0,1; 1; 10} y `class_weight` ∈ {None, balanced}. Las diferencias fueron mínimas y se conservó la configuración del C2.

*Dónde mostrarlo:* `docs/MODELOS.md` §3.2 y §5.2; notebook `02_Colab/`.

**7. ¿Por qué el umbral es 0,15 y no 0,50?**

Porque un mal pagador que se aprueba (falso negativo) cuesta **5 veces** más que rechazar a un buen pagador (falso positivo). Con esa matriz de costos se buscó en entrenamiento el umbral de menor costo, y salió 0,15.

| Umbral | Malos detectados (recall) | Costo |
|---|---|---|
| 0,15 | **80 %** (72 de 90) | 193 |
| 0,50 | 48,9 % | 270 |

Se sacrifica exactitud para frenar a los malos pagadores. La proporción 5:1 es un supuesto de negocio declarado.

*Dónde mostrarlo:* `docs/MODELOS.md` §3.3, `/admin/modelos`.

**8. ¿Cómo se interpretan las métricas (AUC 0,804 y 0,731, y la matriz 107/103/18/72)?**

El **AUC** mide qué tan bien el modelo **ordena** a los clientes del más riesgoso al menos riesgoso (0,5 es al azar; 1 es perfecto). En validación cruzada dio 0,804 ± 0,037, y en la prueba nunca vista 0,731.

La matriz con umbral 0,15:
- **107** buenos aprobados;
- **103** buenos rechazados (el costo de ser prudentes);
- **18** malos que se escaparon;
- **72** malos detectados.

*Dónde mostrarlo:* `/admin/modelos`, `docs/KPIS.md` §3.

**9. ¿Qué es la calibración «a priori» y por qué la usan?**

El dataset UCI tiene **30 %** de malos pagadores, mucho más que una cartera real. La corrección de prior ajusta la probabilidad a una tasa objetivo: `logit(p') = logit(p) + logit(π') − logit(π)`, con π = 0,30 y π' = **0,15** (supuesto S-16).

Ese π' se eligió para que la mora simulada quede cerca de la real: ≈ 4,5 % frente al 4,44 %. **No cambia el orden** de los clientes ni las bandas, que usan la probabilidad del modelo oficial; solo da una probabilidad más realista para mostrar y simular.

*Dónde mostrarlo:* `/cliente/solicitar` (prob. bruta vs calibrada), `docs/SUPUESTOS.md` S-16.

**10. ¿Qué son las bandas Bajo, Medio y Alto y cómo ayudan a decidir?**

| Banda | Regla | Casos | Tasa real de mal pago | Recomendación |
|---|---|---|---|---|
| Bajo | p ≤ 0,15 | 415 | 10,8 % | Aprobación ágil |
| Medio | 0,15 < p ≤ 0,50 | 332 | 31,0 % | Revisión del analista |
| Alto | p > 0,50 | 253 | 60,1 % | Garantía o rechazo |

El analista siempre toma la decisión final.

*Dónde mostrarlo:* `/analista/solicitudes`, `docs/MODELOS.md` §3.4.

**11. ¿Para qué sirve el K-Means y por qué k = 3?**

Agrupa a los clientes por plazo, monto y edad para diseñar acciones por segmento. El codo de la inercia y la **silueta máxima (0,349)** coinciden en k = 3:
- **S1 · créditos grandes y largos:** 40 % de mal pago;
- **S2 · jóvenes con créditos pequeños:** 28 %;
- **S3 · adultos con créditos pequeños:** 20 %.

*Dónde mostrarlo:* resultado de la solicitud (segmento), `docs/MODELOS.md` §4.

**12. ¿Cómo explica el modelo una decisión concreta?**

Cada variable aporta «coeficiente × valor» al logit, y la suma de todos los aportes es exactamente el resultado (está probado en `tests/explicacion.test.ts`). La pantalla muestra los **factores que más suben y los que más bajan** el riesgo de ese cliente (4 y 4 al solicitar; 3 y 3 en la bandeja del analista), por ejemplo «Cuenta con saldo ≥ 200 DM: −0,813».

*Dónde mostrarlo:* `/cliente/solicitar` y `/analista/solicitudes`.

**13. ¿Cómo saben que el modelo de la app es el mismo del notebook?**

Se exportaron los coeficientes del C2 a `ml/artifacts/logistica.json` y la app los aplica en TypeScript. La prueba *golden* compara las 1 000 probabilidades de Python con las de la app: son **iguales**.

*Dónde mostrarlo:* `tests/golden.test.ts`, `ml/golden/golden_predicciones.csv`.

## C. Datos simulados e IA generativa (criterio 4)

**14. ¿Cómo evitan el «círculo vicioso» de evaluar el modelo con datos que él mismo generó?**

Es un riesgo real: en la simulación, si un préstamo cae en mora se sortea con la probabilidad del propio modelo (el «destino latente»). Por eso:
1. Las **métricas oficiales nunca se calculan con datos simulados**: vienen solo de la prueba con datos reales UCI.
2. El reentrenamiento con la cartera simulada lleva el aviso «Prueba de consistencia sobre datos simulados. **No mide precisión real**» y nunca reemplaza al modelo oficial.
3. El destino latente es secreto: no lo ven el analista, las alertas, la IA ni el ZIP de Power BI.
4. Los KPIs de la cartera simulada están rotulados como «simulado».

Con datos reales de la Caja, el círculo desaparece, porque los pagos vendrían de la realidad.

*Dónde mostrarlo:* `/admin/modelos`, `docs/MODELOS.md` §6.1.

**15. ¿Por qué el LLM es una «segunda opinión» y no el modelo principal?**

Por tres razones:
- **La logística se entrenó con datos de crédito y se validó con números;** el LLM no se entrenó con esos datos.
- **El LLM puede variar o inventar,** y depende de un servicio externo con cupo.
- **Su papel es complementario:** da otra mirada con una explicación en español y avisa si «coincide o no coincide con el modelo ML». Nunca cambia la decisión, que la toma el analista.

Medido con 60 casos reales de prueba (`docs/MODELOS.md` §8.3):

| | IA generativa | Logística |
|---|---|---|
| Malos pagadores detectados | 44 % | **89 %** |
| Costo de errores | 61 | **29** |
| AUC | 0,667 | **0,820** |

La IA es más permisiva: en la banda Media dice «paga» donde el modelo pide revisión.

*Dónde mostrarlo:* botón «Segunda opinión IA» en `/analista/solicitudes`.

**16. ¿Qué pasa si se cae la API de la IA o se acaba el cupo gratuito?**

La app **no se rompe**:
- prueba primero OpenRouter y, de respaldo, Gemini;
- cada pedido espera como máximo 12 s y se reintenta una vez;
- guarda en caché la opinión del día;
- respeta el cupo diario (50 y 100);
- si no hay proveedor, muestra la última opinión válida guardada (modo demo) o el aviso «IA no disponible».

El modelo estadístico, los KPIs y las operaciones siguen funcionando. Esto está probado con fallos simulados en `tests/ia-robustez.test.ts`.

*Dónde mostrarlo:* `/admin` (bloque IA generativa, «modo degradado»).

**17. ¿Cómo se traduce la IA en decisiones sobre los KPIs?**

- La **banda** define el camino de la solicitud: aprobación ágil o revisión (KPI «aprobación ágil»).
- Las **alertas de cobranza** ordenan por riesgo las cuotas que vencen en ≤ 7 días y sugieren una acción: recordatorio, llamar o revisar reprogramación (KPIs «cuotas en riesgo atendidas», con meta ≥ 90 %, y «pago tras recordatorio»).
- Los **segmentos** orientan las campañas.
- La **mora simulada** se mide frente a la meta.

*Dónde mostrarlo:* `/analista/cartera` (alertas → «Enviar recordatorios»), `/analista` (KPIs).

**18. ¿Por qué la mora simulada no se compara directamente con el 4,44 % de la SBS?**

Porque la definición SBS (vencidos más cobranza judicial, con umbrales de 15, 30 y 90 días según el tipo de crédito) no se puede replicar con datos simulados. La app usa una simplificación declarada (S-19): saldo de los préstamos con alguna cuota con más de 30 días de atraso entre el saldo vigente, con castigo a los 120 días. Sirve para ver **tendencias**, no para reportar.

*Dónde mostrarlo:* `docs/KPIS.md` §2.

## D. Arquitectura y datos (criterio 2)

**19. ¿Cuál es la arquitectura OLTP/OLAP?**

- **OLTP:** la base transaccional de la app en Supabase (Postgres), con 17 tablas (clientes, billeteras, préstamos, cuotas, movimientos, solicitudes…). Ahí se escribe cada operación.
- **OLAP:** el botón «Exportar» arma un **modelo en constelación** (5 tablas de hechos y 8 dimensiones) en CSV dentro de un ZIP, que Power BI carga desde una carpeta.

El ETL valida claves, integridad referencial y formato, y las medidas DAX reproducen los KPIs de la app.

*Dónde mostrarlo:* `/admin/exportar`, `docs/ARQUITECTURA.md`, `docs/POWERBI.md`.

**20. ¿Cómo saben que los datos que llegan a Power BI son correctos?**

`tests/export-validacion.test.ts` revisa:
- claves únicas y no vacías;
- las 19 relaciones sin datos huérfanos;
- fechas continuas, UTF-8 y punto decimal;
- que no haya datos sensibles.

Además, las 6 medidas DAX calculables dan **exactamente** el mismo valor que la app. Con el Supabase real, la mora, los pagos a tiempo y la aprobación ágil coinciden hasta la cuarta decimal.

*Dónde mostrarlo:* `docs/auditoria/08_powerbi.md`.

**21. ¿Cómo garantizan que un cliente no vea los datos de otro?**

Con tres capas:
- **RLS** (seguridad por fila) en las 17 tablas de Supabase;
- **rutas del servidor** que verifican el rol;
- la **columna secreta** de la simulación, que está bloqueada.

Se probó con los 3 roles y con un usuario anónimo en la base real (9/9), y por HTTP. Las claves de servicio y de IA solo viven en el servidor.

*Dónde mostrarlo:* `docs/RLS_PRUEBAS.md`, `docs/auditoria/05_seguridad.md`.

**22. ¿Cómo «avanza» el tiempo en la simulación?**

La «puesta al día» simula cada día pendiente: ingresos y egresos de la billetera, pagos o atrasos de cuotas, KPIs diarios y notificaciones.
- Corre **sola a medianoche de Lima** (tarea diaria de Vercel) y también en la primera visita del día, sin bloquear la pantalla.
- El admin puede ejecutarla a mano.
- Repetirla no duplica nada.

*Dónde mostrarlo:* `/admin` («Poner al día»), aviso «Poniendo la cartera al día…».

## E. Evolución y límites

**23. ¿Cómo se reentrenaría con datos reales de la Caja?**

1. Cargar los créditos históricos con su resultado: si llegaron a más de 30 días de atraso.
2. Usar las mismas 18 variables, o las equivalentes que tenga la Caja.
3. Entrenar con la misma receta: validación cruzada estratificada y umbral por costo **recalculado** con los costos reales de la Caja.
4. Comparar de nuevo con Gradient Boosting y Random Forest.
5. Activar el nuevo modelo solo si mejora en validación cruzada **y** en una prueba independiente.

La app ya tiene el entrenador en TypeScript, el botón «Reentrenar» y el control de versiones, y nunca sobrescribe el oficial sin una activación explícita.

*Dónde mostrarlo:* `/admin/modelos`, `docs/MODELOS.md` §6.1.

**24. ¿Qué límites tiene el plan gratuito que usan?**

**Supabase Free:**
- 500 MB de base (hoy unos 50 MB);
- 5 GB de transferencia al mes;
- se pausa tras 7 días sin uso; la tarea diaria lo evita.

**Vercel Hobby:**
- 300 s por función (generar 50 clientes tarda menos de 10 s);
- una tarea programada por día;
- respuestas de hasta 4,5 MB (el ZIP se envía por partes);
- una sola región, São Paulo, junto a la base.

**IA gratuita:** 50 pedidos al día en OpenRouter.

Para producción real se pasaría a planes pagados.

*Dónde mostrarlo:* `docs/DESPLEGAMIENTO.md` §4.5.

**25. ¿Cuáles son las principales limitaciones y qué harían con más tiempo?**

**Limitaciones:**
- los datos de entrenamiento son alemanes de 1973–75 y sirven para ordenar el riesgo, no para estimar la mora de la Caja;
- son solo 1 000 casos, con incertidumbre de ± 0,037 en el AUC;
- el costo 5:1 es un supuesto;
- la IA generativa es más permisiva que el modelo (44 % contra 89 % de malos detectados), por eso es solo segunda opinión;
- la app relee la base completa después de cada escritura, lo que consume transferencia.

**Con más tiempo:**
- datos reales de la Caja y recalibración;
- evaluar más casos y otros modelos de IA cuando haya cupo;
- lecturas parciales por tabla;
- un dashboard de Power BI publicado.

*Dónde mostrarlo:* `docs/auditoria/INFORME_FINAL.md` §3.
