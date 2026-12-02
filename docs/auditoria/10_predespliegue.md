# 10 · Preparación del despliegue (Prompt A10)

- **Fecha:** 2026-12-01 (America/Lima).
- **Rama:** `auditoria-a10`, que sale de `auditoria-a9`.
- **Cómo se auditó:**
  - Supabase real **en solo lectura** (MCP): RLS por tabla, migraciones, cuentas demo, corridas, estado del sistema, tamaño y los asesores de seguridad y rendimiento.
  - Documentación oficial de Vercel (límites, regiones, cron, `waitUntil`) y de Supabase (protección de contraseñas filtradas), leída el 2026-12-01.
  - Revisión del código: variables de entorno, rutas pesadas y cálculo de fechas.
  - Exportación real del ZIP de Power BI (solo lectura) para medirlo y guardar la copia de contingencia.
- **Leyenda:** ✅ cumple · 🔧 corregido en A10 (con prueba) · ⏳ se hace en A11 o lo hace el dueño · ➖ aceptado con justificación.

---

## 1. Lista de verificación de producción (A10.1)

| Punto | Estado | Evidencia |
|---|---|---|
| Variables de entorno completas | ✅ código · ⏳ Vercel (A11) | Las 15 variables que lee el código están en `.env.example` y viceversa (`tests/despliegue.test.ts`). 🔧 Faltaba `CRON_SECRET` (nueva) y sobraba `ZONA_HORARIA` (no se usa). La tabla para cargarlas en Vercel está en `docs/DESPLEGAMIENTO.md` §4.2. Vercel aún no tiene proyecto |
| Ninguna variable privada con prefijo público | ✅ | Solo `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (publicable) y `NEXT_PUBLIC_APP_URL`. Una prueba lo exige |
| URL del sitio y redirecciones en Supabase Auth | ✅ no afecta · ⏳ recomendado tras A11 | La app no usa enlaces por correo ni OAuth: crea las cuentas con `email_confirm: true` (`lib/auth.ts:140`, `lib/db/store.ts:318`) y entra con contraseña. Conviene poner la URL de Vercel como Site URL después de desplegar |
| Migraciones aplicadas en producción | ✅ | `list_migrations`: `0001_esquema`, `0002_seguridad`, `0003_concurrencia` y `0004_version_kpi`, iguales a `supabase/migrations/` |
| RLS activo en **todas** las tablas | ✅ | 17 de 17 tablas con `relrowsecurity = true`. Las pruebas reales de A5 dieron 9/9 |
| Usuarios demo creados | ✅ | `perfiles`: `cliente@`, `analista@` y `admin@demo.local` con su rol |
| Cartera inicial (~200 clientes) | ✅ | 300 clientes (semilla 40129, corrida del 2026-11-30); la base ocupa 44 MB de 500 MB |
| Puesta al día probada | ✅ local · ⏳ producción (A11) | Pruebas de A4 y A9 más la prueba en el navegador de A9 (base atrasada 20 días). En el Supabase real, la última fecha procesada es 2026-11-30: la primera visita o el cron de hoy la avanzarán, y A11 lo mide |
| Avisos del asesor de seguridad de Supabase | ➖ | *RLS sin políticas* en `control_concurrencia`: es intencional, solo el servidor la usa. *Protección de contraseñas filtradas* apagada: Supabase dice que «is available on the Pro Plan and above» y el proyecto es Free. Además hay 9 índices sin uso (INFO): la app lee tablas completas y no estorban |

## 2. Límite de duración de las funciones (A10.2)

Según la documentación de Vercel (plan Hobby con Fluid compute, el valor por defecto en proyectos nuevos):
- la duración máxima por función es de **300 s**, igual al valor por defecto;
- el trabajo enviado con `waitUntil` (que es lo que usa `after()`) tiene «the same timeout as the function itself»;
- la respuesta máxima es de 4,5 MB, salvo las respuestas por partes;
- hay una sola región;
- el cron corre como mucho una vez al día, con precisión de ±59 min.

| Proceso | Cómo cabe en 300 s |
|---|---|
| Generar cartera | Como máximo 300 clientes por corrida. El cómputo de la última corrida de 300 tomó 1,9 s (`corridas_generador.duracion_ms`). La escritura son unos 95 lotes de 500 filas; desde `gru1`, junto a la base, se espera bastante menos de 300 s, y A11 lo mide con 50 clientes |
| Puesta al día al entrar | Hasta 10 lotes de 60 días con un presupuesto de **45 s** dentro de `after()`. Si no alcanza, continúa en la siguiente visita |
| Puesta al día del cron | El mismo ciclo con un presupuesto de **240 s** |
| Bloqueo de la base | `SEGUNDOS_BLOQUEO = 280` (`lib/db/store.ts`): se libera antes de que Vercel corte la función |
| IA generativa | `maxDuration = 30` en las 3 rutas de IA, con tiempo de espera por proveedor |

🔧 Las 4 rutas pesadas no declaraban su duración y dependían del valor por defecto (H-88). Ahora declaran `maxDuration = 300`: generar, reentrenar, exportar y puesta al día, más la nueva ruta del cron.

## 3. Zona horaria (A10.3)

✅ **«Hoy» se calcula en America/Lima en todo el código.**
- `hoyLima()` y `fechaLimaDe()` (`lib/config.ts:203-212`) usan `Intl.DateTimeFormat` con la zona de `config/parametros.json`.
- Las usan: la simulación, la puesta al día, los KPI, las alertas, los topes diarios (`lib/limites.ts`) y el cupo de IA (`lib/llm/cupo.ts`).
- Las pantallas formatean con `America/Lima` (`components/formato.ts`).
- Se buscaron en `app/`, `lib/` y `components/` las formas peligrosas: `toISOString().slice(0, 10)` sobre «ahora», `getDate()`/`getHours()` y `toLocale*` sin zona. Ninguna calcula un día civil: las que quedan son marcas de tiempo en UTC (correcto) o fechas armadas con `Date.UTC` a partir de un día civil.
- Nueva prueba con reloj simulado: a las 03:30 UTC del 2-dic, `hoyLima()` da 1-dic (22:30 en Lima); a las 05:00 UTC ya da 2-dic.
- 🔵 La variable `ZONA_HORARIA` estaba documentada, pero el código nunca la leía. Se quitó de `.env.example` y de las guías.

## 4. Plan de contingencia para la sustentación (A10.4)

| Elemento | Estado |
|---|---|
| ZIP de Power BI reciente | ✅ Generado hoy desde el Supabase real (solo lectura): `contingencia/powerbi_export_20261201.zip`, 1,84 MB. Se vuelve a generar con `tests/auditoria/contingencia.test.ts`. `contingencia/` está en `.gitignore` |
| Capturas de cada pantalla | ⏳ En A11, desde la URL pública y con los 3 roles, en `contingencia/capturas/` |
| Video corto (opcional) | ⏳ Lo decide el grupo |
| Opiniones de IA precalculadas | ⏳ Requieren una clave de OpenRouter o Gemini (hoy no hay). El comando ya existe (`docs/DESPLEGAMIENTO.md` §6). Sin claves, la app degrada con aviso |

## 5. Pausa de Supabase Free (A10.5)

✅ Recordatorio en `docs/DESPLEGAMIENTO.md` §6: entrar con los 3 roles el día anterior y verificar que el proyecto no esté pausado. 🔧 Además, por **decisión del dueño (2026-12-01)**, hay una tarea diaria de Vercel que mantiene activa la base y pone la cartera al día a medianoche (H-90).

---

## 6. Hallazgos

### H-26 🟡 · Región de las funciones lejos de la base (abierto desde A1) → 🔧 configurado

**Evidencia:** sin configuración, Vercel crea las funciones en `iad1` (Washington); fuente: https://vercel.com/docs/functions/configuring-functions/region. La base está en `sa-east-1` (São Paulo). En A9, la carga en frío ya tardaba 4,96 s desde Lima.

**Corrección:** nuevo `vercel.json` con `"regions": ["gru1"]`, que según la lista de regiones de Vercel es «gru1 | sa-east-1 | São Paulo, Brazil». El plan Hobby admite una región. **La medición real queda para A11.**

### H-88 🔵 · Las rutas pesadas no declaraban su duración máxima

**Corrección:** `export const maxDuration = 300` en generar, reentrenar, exportar, puesta al día y cron. Una prueba exige además que ninguna ruta pase de 300 s y que el bloqueo (280 s) y el presupuesto del cron (240 s) quepan.

### H-89 🟡 · El ZIP de Power BI dejaría de descargarse con unos 730 clientes

**Evidencia:** `app/api/admin/exportar/route.ts` respondía con el archivo completo en memoria. Vercel corta esas respuestas a los **4,5 MB**. Con el Supabase real, el ZIP pesa 1,84 MB para 300 clientes (≈ 6 KB por cliente), así que pasaría el tope cerca de los 730 clientes. El admin puede llegar ahí con tres corridas más.

**Corrección:** `lib/export/respuesta.ts` envía el ZIP por partes de 256 KB; las respuestas por partes son la excepción documentada al tope. La prueba comprueba que llegan los mismos bytes, en trozos y sin `Content-Length`.

### H-90 🟡 · Supabase Free se pausa tras 7 días sin uso, y el primer visitante del día espera la puesta al día

**Corrección (decisión del dueño):**
- `vercel.json` programa `GET /api/sistema/cron` a las 05:05 UTC (00:05 de Lima).
- La ruta solo acepta `Authorization: Bearer <CRON_SECRET>`: sin el secreto responde 503 y con otro, 401. Compara en tiempo constante.
- Ejecuta la misma puesta al día que la visita (`ejecutarPuestaAlDia`), con un presupuesto de 240 s.
- Se debe cargar `CRON_SECRET` en Vercel (A11).

### H-91 🔵 · Guía de despliegue desactualizada

**Evidencia:** `docs/DESPLEGAMIENTO.md` decía:
- que `gh` no estaba instalado;
- que el bloqueo de la puesta al día era «por proceso» (hay un bloqueo en Supabase desde A1);
- que `AUTH_SECRET` era obligatoria en Vercel (solo la usa el modo local);
- pedía `ZONA_HORARIA`, que no se usa;
- no mencionaba la región, el cron, Fluid compute ni los límites de Hobby.

**Corrección:** guía reescrita, con las secciones 4.1–4.5 de Vercel, el plan de contingencia (§6) y el checklist de seguridad. También se actualizaron `docs/ARQUITECTURA.md` §4 y `.env.example`.

---

## 7. Pruebas nuevas

- **`tests/despliegue.test.ts`** (10 pruebas, sin red):
  - variables de entorno: código igual a `.env.example`, solo 3 públicas, ningún secreto en el ejemplo;
  - región `gru1`;
  - cron diario hacia una ruta GET que existe y que empieza el día de Lima;
  - topes de duración, bloqueo y presupuesto;
  - autorización del cron (503, 401 y 200);
  - descarga por partes;
  - «hoy» en Lima con el reloj en UTC.
- **`tests/auditoria/contingencia.test.ts`** (se activa con `RS_PRUEBA_SUPABASE=1`, solo lectura): exporta el ZIP real a `contingencia/` y comprueba que pesa menos de 4,5 MB.

## 8. Verificación

- `npm test` en verde; lint, tipos y build sin errores (cifras en `ESTADO.md`).
- Las cifras oficiales del C2 no se tocaron.

## 9. Qué queda para A11 (lo hace el dueño, paso a paso)

1. Fusionar las PR #1 a #11 en `main`, en orden.
2. Crear el proyecto en Vercel y cargar las variables de §4.2, incluida `CRON_SECRET`.
3. Desplegar, comprobar la región `gru1` y Fluid compute, y ejecutar el cron con **Run**.
4. Poner la URL de Vercel como Site URL en Supabase Auth.
5. Hacer el recorrido completo de `docs/GUIA_DOCENTE.md`, las capturas de contingencia y medir la primera carga del día.
