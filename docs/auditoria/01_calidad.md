# 01 · Build, calidad de código y pruebas (Prompt A1)

- **Fecha:** 2026-11-29 (America/Lima) · **Rama:** `auditoria-a1` (sale de `auditoria`)
- **Alcance:** lint, typecheck, pruebas y build; revisión de `any`, código muerto, manejo de errores, `Math.random`, zona horaria y números mágicos; corrección de los 🔴 y 🟠 de la capa de datos (decisión del dueño: **ajustar el SQL al código**).

---

## 1. Resultado de las verificaciones

| Verificación | Antes de A1 | Después de A1 |
|---|---|---|
| `npm run lint` | 0 errores (3 avisos de `.venv`, carpeta creada por el auditor) | **0 errores, 0 avisos** |
| `npm run typecheck` | 0 errores | **0 errores** |
| `npm test` | 8 archivos / 34 pruebas | **10 archivos / 46 pruebas** (+4 de integración con Supabase, que se activan con `RS_PRUEBA_SUPABASE=1`) |
| `npm run build` | Correcto, 38 rutas | **Correcto, 38 rutas** |
| Integración con Supabase real | No existía | **4/4 pruebas** (ver §4) |
| Prueba de humo HTTP en modo Supabase | No existía | **21 casos** (ver §5) |

---

## 2. Revisión de calidad (punto 2 del prompt)

| Tema | Resultado | Evidencia |
|---|---|---|
| Tipos `any` | Ninguno en `app/`, `components/` ni `lib/` | búsqueda `: any`, `as any` |
| `Math.random` en la simulación | Ninguno; solo el PRNG con semilla | `lib/generador/prng.ts:1` |
| Fechas sin zona horaria | 2 usos que tomaban el día en UTC → **corregidos** (H-16) | `lib/auth.ts` (fecha de registro), `lib/export/estrella.ts` (fecha de solicitud) |
| Manejo de errores | Correcto: las rutas devuelven 400 con detalle acotado y 500 sin detalles internos (`lib/api.ts:19`); la capa de datos lanza errores con el nombre de la tabla (solo al log del servidor) | `lib/api.ts`, `lib/db/store.ts` |
| Código muerto | `usuarioPorId` no lo usaba nadie y en Supabase devolvía siempre vacío → **eliminado** | `lib/auth.ts` |
| Duplicación | Menor: el armado de la sesión desde el perfil se repite en `obtenerSesion` e `iniciarSesion` (aceptado, 10 líneas) | `lib/auth.ts` |
| Números mágicos | Los límites de la recarga (S/ 50 a S/ 5 000) están fijos en la ruta y no en `parametros.json` (H-27 🔵) | `app/api/cliente/recarga/route.ts:8` |
| Mensajes de validación | Salen **en inglés** ("Too small: expected number to be >=50") (H-18 🟡, para A9) | respuesta de `POST /api/cliente/recarga` con monto 25 |

---

## 3. Corrección principal: la capa de datos en Supabase (H-01 a H-06)

### 3.1 Qué pasaba (explicado simple)

La app tiene dos formas de guardar datos: un **archivo** en la computadora (modo local) o **Supabase** (una base de datos en internet).

- **H-02:** en Vercel no se puede escribir en el disco, así que el modo archivo no sirve en producción.
- **H-01:** el modo Supabase tampoco servía. Las tablas SQL se habían diseñado por separado del código: IDs numéricos contra IDs de texto, y decenas de columnas con otro nombre (`monto` vs `monto_soles`, `analista_id` vs `analista_user_id`, `kpi_diario` completamente distinto). Postgres rechazaba la **primera** escritura.
  - **Reproducido en ejecución** en el proyecto real con una tabla temporal: `ERROR 22P02: invalid input syntax for type bigint: "db45a7a4-…"`.
  - Además, la prueba nueva `tests/esquema.test.ts`, corrida contra el `0001` viejo, falla en la primera tabla (`productos`: faltan `tea_min`, `tea_max`, `mezcla_pct`, `origen`, `activo`).
- **H-03:** se leía cada tabla con una sola consulta, pero Supabase devuelve **máximo 1 000 filas**. Con 50 clientes ya hay 1 567 cuotas y 3 065 movimientos: los saldos y KPIs habrían salido incompletos sin ningún aviso.
- **H-04:** la base se guardaba en la memoria de cada copia del servidor, y el "bloqueo" solo funcionaba dentro de esa copia. En Vercel hay varias copias: una no veía lo que escribía la otra y podía pisarlo.
  - El bloqueo de la puesta al día (`estado_sistema.lock`) se ponía y se quitaba dentro de la misma operación, así que **nunca llegaba a guardarse** (H-24).
- **H-05:** registrarse en modo Supabase solo creaba el usuario. No se creaban cliente ni billetera, y las cuentas demo no existían.
- **H-06:** la puesta al día solo corría si entraba el admin.

### 3.2 Qué se cambió

| Archivo | Cambio |
|---|---|
| `supabase/migrations/0001_esquema.sql` | **Reescrito como espejo exacto de `lib/types.ts`.** IDs `text`, fechas `date`, marcas `timestamptz`, dinero y probabilidades `numeric` exacto. Incluye claves foráneas, CHECK verificados con una cartera de 150 clientes (por ejemplo saldo ≥ 0) y `orden_fila` para conservar el orden de inserción. |
| `supabase/migrations/0002_seguridad.sql` | RLS en todas las tablas. Con sesión solo se **lee** (el cliente lo suyo, el personal la cartera). `destino_latente` sin permiso de lectura para nadie salvo el servidor; `anon` sin permisos. Corrige además un defecto del esquema viejo: no daba `USAGE` sobre el esquema `private`, así que las políticas habrían fallado. |
| `supabase/migrations/0003_concurrencia.sql` | Tabla `control_concurrencia` y funciones `rs_tomar_bloqueo` / `rs_liberar_bloqueo`: bloqueo y número de versión **compartidos** por todas las copias del servidor. Si un proceso se cae, el bloqueo vence solo. |
| Migraciones viejas `0002`–`0004` | Eliminadas, porque correspondían al esquema incompatible (quedan en el historial de Git). |
| `lib/db/store.ts` | **Lectura paginada** de 1 000 en 1 000, en orden. **Escritura solo de filas nuevas o cambiadas**, en orden de dependencias y por lotes de 500. Bloqueo y versión en la base. La copia en memoria se relee cuando otra instancia guardó. Marcas de tiempo normalizadas al formato del código. Error claro si se intenta el modo local en Vercel. Cuentas demo creadas en Supabase Auth. |
| `lib/auth.ts` | El registro en Supabase crea el usuario con la API de administración (correo ya confirmado: el plan gratis limita los correos por hora) y luego perfil, cliente y billetera. Si algo falla, se deshace. La edad se calcula con la fecha completa y **se rechazan menores de 18** (H-17). La fecha de registro se toma en hora de Lima. |
| `lib/generador/cartera.ts` | Vincula el cliente demo al primer cliente generado también en modo Supabase. |
| `app/api/cliente/solicitud/route.ts` | La notificación "nueva solicitud" a los analistas usa `perfiles` (antes solo funcionaba en modo local). |
| `lib/generador/ponerAlDia.ts` + layouts de los 3 roles | **H-06:** al entrar un usuario con sesión, `after()` ejecuta la puesta al día **después** de enviar la página (no congela la pantalla). Si ya está al día no escribe nada. |

---

## 4. Pruebas nuevas

| Prueba | Qué demuestra |
|---|---|
| `tests/esquema.test.ts` (4) | Cada tabla y columna que escribe el código existe en el SQL, y ninguna columna obligatoria queda vacía. **Falla con el esquema viejo** y pasa con el nuevo. |
| `tests/store.test.ts` (7) | Normalización de filas leídas, orden de dependencias, envío de `null` cuando el código borra un campo, que no se reenvían filas sin cambios y que `usuarios_locales` nunca va a Supabase. |
| `tests/config.test.ts` (+1) | `fechaLimaDe` devuelve el día de Lima y no el de UTC (por ejemplo, 21:00 en Lima sigue siendo el mismo día). |
| `tests/supabase.integracion.test.ts` (4, contra el proyecto real) | **(a)** Genera 50 clientes y una **segunda instancia** relee exactamente lo mismo, con más de 1 000 cuotas y movimientos (paginación). **(b)** Crea las 3 cuentas demo y vincula al cliente demo. **(c)** 10 escrituras simultáneas desde dos instancias sobre la misma fila terminan en 10, sin cambios perdidos. **(d)** La puesta al día es idempotente. |

Ajuste de pruebas existentes: en `tests/export.test.ts` y `tests/mejoras.test.ts` la solicitud de ejemplo estaba creada el `2025-01-01T00:00Z`, que en Lima es el **31-dic-2024 a las 7 p. m.**, antes del inicio del sistema. El corte en UTC lo escondía. Se movió a las 10:00 de Lima; lo que verifican esas pruebas no cambió.

---

## 5. Prueba de humo en la app real (modo Supabase, local)

Servidor `next dev` con las claves del proyecto `riesgoscore-huancayo`:

| Caso | Esperado | Obtenido |
|---|---|---|
| `GET /`, `GET /fuentes` | 200 | ✅ 200 |
| Login cliente / analista / admin | 200 | ✅ 200 (los tres) |
| Login con clave incorrecta | 401 | ✅ 401 |
| `/cliente`, `/cliente/billetera`, `/cliente/cuotas` (cliente) | 200 con su nombre | ✅ 200, "Cliente Demo" |
| `/analista`, `/analista/cartera`, `/analista/solicitudes` | 200 | ✅ 200 |
| `/admin`, `/admin/modelos` | 200 | ✅ 200 |
| `/admin` con sesión de cliente | redirige a login | ✅ 307 |
| `POST /api/admin/generar` con sesión de cliente | 401 | ✅ 401 |
| Recarga de S/ 100 (cliente demo) | 200 y saldo sube | ✅ 200; saldo 96 238,40 |
| Registro de cliente nuevo → entra a su portal | 200 con su nombre | ✅ 200, "Prueba Auditoria" |
| Recarga de S/ 100 (cliente nuevo) | saldo 100 guardado en la base | ✅ verificado por SQL: saldo 100 y 1 movimiento |
| Registro con fecha de nacimiento 2012 | rechazado | ✅ 400, "Debes ser mayor de edad…" |
| Errores en el log del servidor | ninguno | ✅ ninguno |

Tiempos: lecturas de 0,7 a 1,7 s y escrituras de unos 1,8 s desde Lima, por las idas y vueltas al servidor de São Paulo. Se revisa en A9/A10 (H-26: poner las funciones de Vercel en la región `gru1`, junto a la base).

Datos que quedaron en la base real: cartera de 50 clientes (semilla 40129), las 3 cuentas demo y **1 cliente de prueba** (`auditoria.a1.…@demo.local`). Ese cliente se puede borrar antes de la sustentación; se pedirá permiso.

---

## 6. La mora simulada estaba mal calculada (H-21 🔴 → corregido)

### 6.1 El error de fórmula

- **Evidencia antes del arreglo (SQL en la base real):**
  - de los 698 días de `kpi_diario`, la mora valía **solo 0 % o 100 %**;
  - la de hoy era 100 %, con `saldo_atrasado = saldo_vigente`.
  - Con 150 clientes en local pasaba lo mismo.
- **Causa:** `lib/generador/kpis.ts` (versión anterior, líneas 21-29).
  - El "saldo total" solo sumaba el capital de las cuotas **ya vencidas y no pagadas**, las mismas del numerador.
  - No cumplía el plan (4.3) ni el supuesto S-19.
  - Además, el histórico usaba el estado **final** de cada cuota, es decir, información del futuro.

### 6.2 Qué se cambió

- `lib/generador/kpis.ts` aplica la definición del **plan 4.3**: *saldo de los préstamos con alguna cuota con más de 30 días de atraso / saldo total vigente*.
  - "Saldo" = capital de las cuotas no pagadas, **incluidas las futuras**.
  - Todo se calcula **a la fecha**, con la fecha real de pago de cada cuota.
- `VERSION_KPI` + columna `estado_sistema.version_kpi` (migración `0004_version_kpi.sql`): si una base tiene KPIs calculados con la fórmula vieja, la puesta al día **recalcula todo el histórico sola** y lo anota en la bitácora.
- Se actualizaron los textos en la pantalla del analista, `parametros.json`, `SUPUESTOS.md` (S-19), `FUENTES.md` §3 y `KPIS.md`.
  - En `KPIS.md` se agregó la **consulta SQL de verificación** que pedía el Prompt 8.

### 6.3 Pruebas

- `tests/kpis.test.ts` se reescribió con 7 casos:
  - la mora no es 0 ni 100 con cuotas futuras;
  - el umbral: 30 días todavía no es mora, 31 sí;
  - el cálculo "a la fecha";
  - el conteo de cuotas;
  - los préstamos no desembolsados se ignoran;
  - idempotencia;
  - el histórico tiene valores intermedios.
- **Con la fórmula vieja fallan 5 de los 7**; con la nueva pasan todos.
  - La prueba anterior no detectaba el error porque su escenario no tenía cuotas futuras.
- En la base real, después del recálculo automático:
  - la consulta SQL independiente da **exactamente** lo mismo que la app (93,2568 %, saldo vigente S/ 63 622,12, saldo atrasado S/ 59 331,95);
  - el histórico ahora tiene 273 valores distintos (517 días intermedios) y un promedio de **9,9 %** en 2026.

## 7. La cartera generada "se vaciaba" (H-28 🔴 → corregido)

### 7.1 Qué pasaba

Con la fórmula ya correcta, **la mora de hoy daba 93 %** (base real, 50 clientes):
- de 71 préstamos, 63 estaban cancelados y 8 en mora, sin ninguno vigente;
- 5 de los 8 en mora eran de **buenos pagadores**.

Medición en local (150 clientes, semillas 40129 / 7 / 2026): solo **10 %–14 %** de los préstamos tenían saldo hoy, la mora de hoy era **99 %–100 %** y había entre **11 y 17** préstamos de pagadores en mora.

**Causas (en `lib/generador/cartera.ts`, versión anterior):**
1. La fecha de desembolso se limitaba a `diasTotales - nCuotas × diasCuota - 5`: **todo préstamo debía terminar antes de hoy**. El plan 5.2.7 pide que haya préstamos vigentes, cancelados y en mora.
2. El ingreso mínimo era 1,3 veces la cuota de **un periodo**. En un préstamo diario eso es 1,3 veces la cuota de un día, aunque se pagan 30 cuotas al mes; luego se restaban egresos del 35 %–65 %. **Los buenos pagadores se quedaban sin saldo.**
3. "Retrasos en el pasado" (UCI) dejaba una cuota **impaga para siempre** en un préstamo anterior, en vez de un atraso pagado.
4. **H-19:** la fecha de cada solicitud era el día de la generación, así que en Power BI todas caían el mismo día.
5. **H-20:** `estimarFilas` suponía 26 movimientos y 30 cuotas por cliente; en realidad son unos 65 y 62.

### 7.2 Decisiones del dueño y supuestos nuevos

| Supuesto | Valor | Por qué |
|---|---|---|
| **S-21** Castigo | 120 días de atraso (decisión del dueño) | Atraso de la categoría "Pérdida" de la SBS para micro y pequeña empresa y consumo. La mora publicada excluye castigos. La fuente se verifica en A7. |
| **S-22** Renovación | 75 % de clientes con préstamo en curso hoy (decisión del dueño) | En una Caja la mayoría renueva su crédito. |
| **S-23** Ingreso coherente | Cuota mensual / ingreso dentro del rango de la categoría UCI `cuota_sobre_ingreso`; cuota + egresos ≤ 90 % del ingreso | Corrige la causa 2 y deja el perfil coherente con UCI (plan 5.2). |
| **S-16** π' por defecto | **0,15** (antes 0,044) | El plan 5.2.4 dice que π' "se elige para que la mora simulada quede cerca de la real". π' es la probabilidad de que un préstamo caiga en impago **en su vida**, no el ratio de mora. Con castigo a 120 días, cada moroso pesa en la mora solo unos 90 días. |

Barrido de π' (300 clientes, semillas 40129 / 7 / 2026), mora de hoy:

| π' | Resultado |
|---|---|
| 0,044 | 2,5 / 1,5 / 0,3 % |
| 0,10 | 4,4 / 2,1 / 0,3 % |
| 0,15 | 5,4 / 3,5 / 0,7 % |
| 0,20 | 6,2 / 4,3 / 2,6 % |

Con **π' = 0,15** y 200 clientes, en 6 semillas: 8,2 / 2,7 / 3,4 / 1,8 / 5,6 / 5,2 %. El **promedio es 4,5 %**, frente al 4,44 % real de PCR. La mora de una sola cartera varía bastante porque depende de pocos préstamos atrasados.

### 7.3 Qué cambió en el código

- **`lib/generador/cartera.ts`:**
  - el préstamo actual sigue en curso con probabilidad S-22 y los anteriores van antes, uno tras otro, sin superponerse;
  - el plazo del préstamo actual es el del crédito UCI remuestreado, acotado al producto y a la frecuencia;
  - el ingreso sigue S-23;
  - "Retrasos en el pasado" = una cuota pagada entre 10 y 45 días tarde;
  - la solicitud se fecha de 1 a 5 días antes del desembolso;
  - búsquedas de cuotas con índice (antes recorría toda la lista por cada pago).
- **`lib/generador/kpis.ts`:** castigo en el ratio y `estadoPrestamo()` único, que también usa la puesta al día. `VERSION_KPI` pasa a `plan-4.3-v3`, así que los históricos se recalculan solos.
- **`estimarFilas`:** promedios medidos (H-20).

### 7.4 Resultado (local, 150 clientes, semillas 40129 / 7 / 2026)

| Indicador | Antes | Después |
|---|---|---|
| Préstamos con saldo hoy | 10 %–14 % | **58 %–63 %** |
| Préstamos de pagadores en mora | 11–17 | **0** |
| Mora de hoy | 99 %–100 % | **2,4 %–5,4 %** con 300 clientes |

### 7.5 Pruebas

- `tests/cartera.test.ts` (8 casos): hay préstamos en curso, terminados y atrasados; mora de hoy en un rango creíble; pagadores sin mora; ingreso coherente con su categoría; solicitudes fechadas antes del desembolso; préstamos sin superponerse; "retrasos en el pasado" pagados tarde; castigo y estimación de filas. **Con el generador viejo fallan los 8.**
- `tests/kpis.test.ts`: +1 caso de castigo.
- `tests/auditoria/medir_cartera.test.ts`: script de medición reproducible, que se activa con `RS_MEDIR_CARTERA=1`.

### 7.6 Cartera regenerada en Supabase (2026-11-29)

**Borrado de la cartera vieja (51 clientes):**
- El dueño autorizó el borrado.
- El conector de Supabase rechazó dos veces el SQL destructivo, así que **el dueño lo ejecutó en el panel** con `supabase/scripts/reiniciar_cartera.sql`.
- Se conservaron las 3 cuentas demo, los productos y el modelo oficial.

**Cartera nueva** (`tests/auditoria/generar_cartera_supabase.test.ts`, que solo genera si la base está vacía), con 300 clientes y semilla 40129:
- 387 préstamos, 18 666 cuotas y 19 413 movimientos;
- 25 s en total;
- base de **31 MB** de los 500 MB gratis.

**Verificación por SQL en la base real:**
- la mora de hoy calculada por la app es **5,4247 %** y la consulta independiente de `docs/KPIS.md` da **5,4247 %**: idénticas;
- el saldo vigente (S/ 12 438 153,70) y el atrasado (S/ 674 726,51) también son idénticos;
- préstamos: **216 vigentes, 142 cancelados, 11 en mora y 18 castigados**;
- 1 solo préstamo de un buen pagador atrasado;
- solicitudes repartidas en 284 fechas distintas;
- 488 cuotas vencen en los próximos 7 días (material para las alertas);
- histórico: 193 valores distintos, máximo 5,77 % y promedio de 2026 de 1,84 %. La mora sube hacia hoy a medida que la cartera crece.

**App en modo Supabase:**
- login de los 3 roles: 200;
- `/analista` y `/admin` muestran **mora simulada 5,42 %**;
- el cliente demo ve un saldo de S/ 84 183, 21 cuotas por pagar y la próxima con vencimiento el 30/11/2026;
- sin errores en el log.

---

## 7. Hallazgos de A1

Ver la tabla completa en [`ESTADO.md`](ESTADO.md): H-01 a H-06, H-16, H-17, H-22 a H-24 corregidos; H-21 (🔴) abierto; H-15, H-18 a H-20 y H-25 a H-27 abiertos o aceptados con justificación.
