# 04 · Coherencia del generador y de la «puesta al día» (Prompt A4)

- **Fecha:** 2026-11-30 (America/Lima).
- **Rama:** `auditoria-a4`, que sale de `auditoria-a3`.
- **Cómo se auditó:**
  - Script automático `tests/generador.test.ts`, que corre en el `npm test` normal con 150 clientes.
  - La corrida completa usa 300 clientes con semilla 40129: `$env:RS_N_GENERADOR = "300"; npx vitest run tests/generador.test.ts`.
  - Medición con 6 semillas (`tests/auditoria/medir_cartera.test.ts`).
  - Consultas SQL de solo lectura al Supabase real para medir el tamaño de la base.
- **Leyenda:** ✅ cumple · 🔧 corregido en A4 (con prueba).

---

## 1. Resultado por punto del prompt

| Punto | Qué se comprobó | Resultado |
|---|---|---|
| Determinismo | Dos corridas con la misma semilla en bases vacías dan la misma huella SHA-256 del contenido. Los UUID y las marcas de creación se reemplazan por su orden. Otra semilla da otra huella | ✅ |
| «Solo agrega» | Una segunda corrida deja **idénticas** todas las filas previas, generadas o registradas a mano: clientes, billeteras, solicitudes, préstamos, cuotas y movimientos | ✅ |
| Fechas | Nada antes del 1-ene-2025 ni después de hoy (Lima). Ningún pago antes de su vencimiento ni del desembolso. Vencimiento = desembolso + n × días de la frecuencia. El registro es anterior al primer desembolso | ✅ |
| Fecha de nacimiento | Debe coincidir con la edad | 🔧 H-50 |
| Amortización | La cuota sale de la fórmula con la tasa del periodo derivada de la TEA. Intereses ≥ 0. Capital + interés = cuota | ✅ |
| Suma de capitales | La suma de capitales debe ser exactamente el monto | 🔧 H-51 |
| Billetera | Saldo = suma de movimientos. Nunca negativo. Cada cuota pagada tiene exactamente un movimiento de pago y ninguna impaga lo tiene | ✅ |
| Saldos acumulados | La billetera no debe guardar el préstamo entero ni años de ahorro | 🔧 H-39 |
| Perfil | `n_creditos_banco`, `historial_crediticio` y `cuota_sobre_ingreso` deben ser coherentes con lo generado | 🔧 H-47 |
| Distribuciones | La mezcla de productos se parece a `parametros.json`. Montos, plazos, frecuencias y TEA quedan dentro de cada producto | 🔧 H-44, H-46 |
| Mora simulada | Debe ser razonable con el π' por defecto, comparada con el 4,44 % real | 🔧 H-45 y H-48; ver §3 |
| Puesta al día | Idempotente. Dos llamadas simultáneas no duplican pagos. Procesa por lotes de 60 días y retoma | ✅ |
| Cartera desactualizada | Debe procesarse antes de agregar una corrida | 🔧 H-49 |
| Volumen | Filas por corrida, tamaño medido en Supabase y proyección a 500 MB | 🔧 H-52; ver §4 |

**Prueba con 300 clientes (semilla 40129):**
- 15 de 15 comprobaciones en verde.
- 0 clientes fuera de su categoría de créditos o de cuota/ingreso.
- 0 casos de «Retrasos en el pasado» sin evidencia de atraso.
- 0 ingresos por encima de S/ 12 000.
- 0 buenos pagadores en mora.

---

## 2. Hallazgos y correcciones

### H-44 🟠 · Los montos no seguían el supuesto documentado S-13

- **Evidencia:**
  - `docs/SUPUESTOS.md` (S-13) dice: «log-normal truncada… con media anclada al ticket real S/ 14 124».
  - El código (`montoDesdeUCI`, antes en `lib/generador/cartera.ts`) repartía el percentil UCI **en línea recta** entre el mínimo y el máximo de cada producto.
- **Consecuencias:**
  - El préstamo típico de pequeña empresa salía cerca de S/ 100 000, unas 7 veces el ticket real.
  - El ingreso, que se deriva de la cuota (S-23), pasaba el máximo de S/ 12 000 (S-12) en **122 de 150 clientes**.
- **Corrección:**
  - `lib/ml/montos.ts` implementa S-13 tal como está escrito: lognormal truncada al rango del producto, con media sin truncar = S/ 14 124 y la dispersión del logaritmo de los montos UCI (σ = 0,78).
  - La misma traducción, al revés, convierte el monto de una solicitud de la app en el monto UCI que recibe el modelo (`montoAReferenciaUCI`).
  - Se agregó la **capacidad de pago**: si el ingreso necesario pasa S/ 12 000, el préstamo se reduce, sin bajar del mínimo del producto.
- **Resultado:** el monto medio del préstamo actual es S/ 11 704 (mediana S/ 8 900) y ningún ingreso pasa el máximo.
- **Efecto colateral (correcto):** como la escala es otra, una solicitud de S/ 14 000 ahora equivale a un monto UCI más alto que antes y su riesgo sube un poco. Las cifras oficiales del C2 no cambian, porque se calcularon con los montos UCI originales.

### H-45 🟠 · La mora simulada se disparaba con los días (de ~5 % a 15–21 % en 90 días)

- **Evidencia:** se generaron 300 clientes, se avanzó el reloj y se puso al día. La mora fue:

  | Semilla | Al generar | 60 días | 90 días |
  |---|---:|---:|---:|
  | 40129 | 5,9 % | 11,6 % | 14,8 % |
  | 1 | 2,9 % | 20,5 % | 21,4 % |
  | 2 | 5,1 % | 13,2 % | 20,2 % |

- **Dos causas:**
  1. La puesta al día nunca otorgaba préstamos nuevos. Los buenos pagadores terminaban y la cartera se achicaba, mientras los morosos se quedaban hasta el castigo.
  2. El generador hace que un préstamo moroso deje de pagar desde una cuota al azar. La puesta al día, en cambio, lo hacía fallar **desde la siguiente cuota**. Así, todos los morosos que aún no habían fallado caían juntos en las semanas siguientes.
- **Corrección:**
  - **S-27 (decisión del dueño):** al terminar de pagar, un cliente generado renueva con probabilidad 75 % (S-22), entre 5 y 30 días después. La renovación tiene el mismo producto, plazo y monto, solicitud con banda y factores, y desembolso + uso del préstamo.
  - `cuotaDeFalla()` (`lib/generador/prng.ts`) da la **misma** cuota de falla en los dos procesos.
  - Ambos son deterministas e idempotentes.
- **Resultado:** la mora se mantiene entre 1 % y 8 % durante 180 días, con 3 semillas de 300 clientes y unas 100 renovaciones por semilla. La prueba de 75 días exige que haya renovaciones con factores, mora < 12 % y 0 buenos pagadores en mora.

### H-39 🟡 · Las billeteras acumulaban saldos enormes (abierto en A2)

- **Evidencia:**
  - El desembolso entero quedaba en la billetera, sin usar.
  - El excedente de cada mes se acumulaba.
  - La cobertura saldo/cuota tenía mediana de 78 veces y máximo de 1 048, así que la parte de cobertura de las alertas (S-24) no servía.
- **Corrección (S-26):**
  - El préstamo se usa el mismo día y queda una reserva de 1 mes de cuotas.
  - Cada mes, después del egreso, el saldo que pasa de medio mes de ingreso se reinvierte. Esto aplica solo a clientes generados: la billetera de un usuario registrado no se toca.
  - Hay dos parámetros nuevos en `config/parametros.json`, con origen «supuesto».
- **Resultado:** la billetera cubre 2,2 meses de cuotas (mediana) y 4,0 meses (p90).

### H-38 🟡 · Las solicitudes generadas no tenían factores explicativos (abierto en A2)

**Corrección.** Cada solicitud generada o renovada guarda los factores que suben y bajan el riesgo, calculados con el modelo oficial, igual que una solicitud de la app.

### H-46 🟡 · Préstamos fuera de los límites del producto

- **Evidencia.** Había hipotecarios **diarios** de 4 meses, cuando el plazo mínimo del hipotecario es 12. La frecuencia diaria tiene tope de 3 meses (S-10) y el corte de 120 cuotas dejaba el plazo en 4 meses. Además, los préstamos anteriores duraban de 2 a 8 meses aunque el producto exigiera más.
- **Corrección.**
  - Solo se usan frecuencias cuyo tope alcanza el plazo mínimo del producto.
  - Todos los plazos se fuerzan a ser al menos el mínimo del producto.

### H-47 🟡 · Perfil incoherente con lo generado (plan 5.2.7)

- **Evidencia (150 clientes):**
  - 16 clientes tenían un número de préstamos que no cuadraba con `n_creditos_banco`: «2 a 3» siempre daba 2, y si la línea de tiempo no alcanzaba se perdían préstamos.
  - 3 de 6 clientes con «Retrasos en el pasado» no tenían ningún préstamo anterior con atraso.
  - 1 cliente tenía cuota/ingreso fuera de su categoría, porque el piso de ingreso de S-12 bajaba la proporción.
- **Corrección:**
  - «2 a 3» da 2 o 3 préstamos y «4 o más» da 3 (el plan limita a 1–3 préstamos desde 2025; los demás son anteriores y no se simulan).
  - «Retrasos en el pasado» fuerza un préstamo anterior con una cuota pagada tarde.
  - Si aun así no cabe, la categoría se **recalcula** como en el formulario 5.3.

### H-48 🟡 · Un buen pagador sin saldo quedaba en mora para siempre

- **Evidencia.** Con la semilla 1, un pagador tenía 18 cuotas vencidas: si en la fecha de una cuota no tenía saldo, el generador ya no volvía a intentar cobrarla.
- **Corrección.** La cuota se cobra tarde con el siguiente ingreso o recarga.
- **Resultado:** 0 buenos pagadores en mora en las 6 semillas.

### H-49 🟡 · Generar sobre una cartera desactualizada dejaba cuotas pendientes para siempre

- **Evidencia (lectura del código):**
  - `generarCorrida` marcaba la cartera como procesada hasta hoy sin procesar los días que faltaban.
  - `procesarDia` solo cobraba cuotas que vencían **ese mismo día**, así que una cuota con vencimiento pasado quedaba «pendiente».
- **Corrección:**
  - Antes de generar, se procesan los días faltantes (`avanzarHasta`).
  - Una cuota pendiente con vencimiento pasado también se cobra.
- **Prueba:** se genera, se adelanta el reloj 20 días y se genera otra vez. Ninguna cuota vieja queda pendiente con el vencimiento pasado.

### H-52 🟡 · El aviso de 500 MB ignoraba lo que ya estaba guardado

- **Evidencia.** `estimarFilas` comparaba solo la corrida nueva contra 450 MB, así que el aviso nunca salía. Además, sus promedios eran de A1.
- **Corrección:**
  - El aviso suma la base actual, la corrida nueva y unos 12 MB fijos del proyecto.
  - Los promedios se actualizaron con lo medido.
  - La pantalla muestra «Base después de generar ≈ X de 500 MB».

### Hallazgos 🔵 menores (corregidos)

- **H-50 · Fecha de nacimiento:** siempre era el día 15 de un mes al azar. En 1 de cada 12 casos la edad no cuadraba con la fecha. Ahora la fecha sale de la edad.
- **H-51 · Suma de capitales:** cada capital se redondeaba por separado y la suma podía diferir del monto en S/ 0,01–0,02. Ahora el cronograma trabaja en céntimos y la suma es exacta.
- **H-53 · Velocidad de la puesta al día:** cada cuota buscaba su préstamo y su billetera recorriendo toda la tabla. Ahora usa mapas: 75 días de 100 clientes en ≈ 0,3–0,4 s.
- **H-54 · Reentrenamiento (A3):** al reentrenar con la cartera local, el producto se buscaba solo por código. Si no lo encontraba, usaba un rango de montos por defecto. Ahora la traducción acepta el id o el código.

---

## 3. Mora simulada vs real (4,44 %)

Se midieron 6 semillas de 300 clientes con el π' por defecto (0,15):

| Semilla | Préstamos con saldo hoy | Mora de hoy | Mora promedio 2026 |
|---|---:|---:|---:|
| 40129 | 58 % | 3,51 % | 2,76 % |
| 1 | 61 % | 5,71 % | 2,34 % |
| 2 | 60 % | 5,54 % | 3,14 % |
| 3 | 63 % | 4,14 % | 4,11 % |
| 7 | 56 % | 2,55 % | 2,69 % |
| 2026 | 59 % | 3,11 % | 2,81 % |
| **Promedio** | | **4,09 %** | **2,98 %** |

**Por qué no da exactamente 4,44 %:**
- **Muestra chica:** con unos 225 préstamos en curso, un solo préstamo moroso de S/ 20 000 mueve la mora medio punto. Por eso va de 2,6 % a 5,7 % según la semilla.
- **Otra definición:** la mora simulada es una simplificación declarada de la SBS (S-19): un solo umbral de 30 días, castigo a los 120 días (S-21) y sin refinanciados.
- **Otro objetivo de calibración:** π' = 0,15 calibra la **proporción de préstamos morosos**, no el ratio de saldos.
- **Historial más bajo:** el promedio de 2026 sale menor que el de hoy porque al inicio de la serie la cartera recién se estaba formando.

La mora de hoy promedio (4,1 %) queda cerca del 4,44 % real, como pide el plan («cerca de la real»). No es una estimación de la mora de la Caja.

## 4. Volumen

- **Filas por cliente** (300 clientes, generador corregido):

  | Tabla | Filas por cliente |
  |---|---:|
  | Movimientos | 87,7 |
  | Cuotas | 66,9 |
  | Préstamos | 1,4 |
  | Solicitudes | 1,4 |
  | Clientes y billeteras | 1 cada una |

  En total son unas **162 filas por cliente**, o **48 536 filas por corrida de 300**. La estimación previa da 47 940 (error del 1 %).
- **Tamaño medido en Supabase** (cartera actual, generador viejo, 300 clientes):
  - Base de 32,5 MB: unos 20 MB de datos y unos 12 MB fijos (sistema y Auth).
  - Con índices: 497 bytes por movimiento y 440 bytes por cuota.
- **Proyección:**
  - Una corrida de 300 clientes ≈ 22 MB.
  - En 500 MB caben unas **22 corridas de 300** (≈ 6 600 clientes).
  - La puesta al día agrega unos 2 MB por mes por cada 300 clientes.
  - Desde A4, el aviso de la pantalla considera la base completa.

## 5. Pruebas nuevas

- `tests/generador.test.ts` tiene 15 comprobaciones:
  - determinismo, «solo agrega», fechas, edad, amortización, billetera, perfil, distribuciones, mora y cobertura, factores y volumen;
  - puesta al día por lotes con dos llamadas simultáneas, idempotencia y renovaciones;
  - corrida sobre una cartera desactualizada;
  - reinversión del excedente;
  - aviso de tamaño.
- Antes de las correcciones, **6 de las 12 comprobaciones iniciales fallaban** con el código anterior.
- Resultado: `npm test` pasa con 18 archivos y 99 pruebas en verde.

## 6. Archivos tocados

- **Generador:**
  - `lib/generador/cartera.ts`
  - `lib/generador/ponerAlDia.ts`
  - `lib/generador/amortizacion.ts`
  - `lib/generador/prng.ts`
  - 🆕 `lib/generador/billetera.ts`
- **ML y configuración:**
  - 🆕 `lib/ml/montos.ts`
  - `lib/ml/predict.ts`
  - `lib/config.ts`
  - `lib/types.ts`
  - `config/parametros.json` (2 parámetros nuevos)
- **Pantallas y rutas:**
  - `app/admin/generar/acciones.ts`
  - `app/api/admin/generar/route.ts`
  - `components/admin/formulario-generacion.tsx`
- **Pruebas:**
  - 🆕 `tests/generador.test.ts`
- **Documentos:**
  - `docs/SUPUESTOS.md` (S-10, S-13 y S-23 actualizados; S-26 y S-27 nuevos)
  - `docs/auditoria/04_generador.md`
  - `docs/auditoria/ESTADO.md`
