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

### 6.4 Hallazgo nuevo: la cartera generada "se vacía" (H-28 🔴, abierto → A4)

La fórmula ya es correcta, pero **la mora de hoy da 93 %** por cómo el generador arma la cartera (SQL en la base real, 50 clientes):

- **No queda ningún préstamo al día:** de 71 préstamos, 63 ya están **cancelados** y 8 en mora; ninguno vigente. El plazo promedio es de solo 5,5 meses y el último desembolso fue el 22-sep-2026. El plan 5.2.7 pide que haya préstamos vigentes, cancelados y en mora.
- **La calibración π' sí funciona:** solo 3 préstamos (4,2 %) nacieron "morosos", cerca del 4,44 % real.
- **Pero 5 de los 8 préstamos en mora son de clientes "pagadores"** que no tenían saldo en la billetera el día del cobro y quedaron más de 30 días atrasados.

Se corrige en el generador (A4). Puede requerir decisiones de supuestos (desembolsos más recientes, castigo de préstamos antiguos, liquidez de la billetera), que se consultarán antes.

---

## 7. Hallazgos de A1

Ver la tabla completa en [`ESTADO.md`](ESTADO.md): H-01 a H-06, H-16, H-17, H-22 a H-24 corregidos; H-21 (🔴) abierto; H-15, H-18 a H-20 y H-25 a H-27 abiertos o aceptados con justificación.
