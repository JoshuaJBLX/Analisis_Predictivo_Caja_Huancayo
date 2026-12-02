# Estado de auditoría · RiesgoScore Huancayo

- **Última actualización:** 2026-11-29 · Prompt **A0** (arranque e inventario)
- **Rama:** `auditoria` (desde `main` @ `c601a28`)
- **Informes:** [`00_inventario.md`](00_inventario.md)

## Avance por prompt

| Prompt | Tema | Estado |
|---|---|---|
| A0 | Arranque e inventario | ✅ Hecho |
| A1 | Build, calidad y pruebas | Pendiente |
| A2 | Cumplimiento funcional por rol | Pendiente |
| A3 | Exactitud del ML | Pendiente |
| A4 | Generador y puesta al día | Pendiente |
| A5 | Seguridad | Pendiente |
| A6 | IA generativa | Pendiente |
| A7 | Honestidad de datos y fuentes | Pendiente |
| A8 | Exportación Power BI | Pendiente |
| A9 | UX, accesibilidad y rendimiento | Pendiente |
| A10 | Pre-despliegue | Pendiente |
| A11 | Despliegue y verificación | Pendiente |
| A12 | Informe final y preguntas del docente | Pendiente |

## Verificaciones del auditor

| Verificación | Resultado | Fecha |
|---|---|---|
| `npm install` | OK, 0 vulnerabilidades | 2026-11-29 |
| `npx vitest run` | 8 archivos / 34 pruebas en verde | 2026-11-29 |
| `lint` / `typecheck` / `build` | Pendiente (A1) | — |

## Tabla de hallazgos

Severidad: 🔴 crítico · 🟠 alto · 🟡 medio · 🔵 bajo. "Verificación" dice si se comprobó leyendo el código (estática) o ejecutando (en ejecución).

| ID | Sev. | Hallazgo | Evidencia | Verificación | Estado |
|---|---|---|---|---|---|
| H-01 | 🔴 | **El modo Supabase no puede escribir.** El esquema usa `id bigint generated always as identity` en 16 tablas y `estado_sistema.id = 1`; el código guarda `id = crypto.randomUUID()` y `"estado-unico"` con `upsert(onConflict: "id")`. Además el código usa columnas que no existen en SQL (`clientes.sector`, `cuotas.recordatorio_enviado_en`, `perfiles.nombre` en vez de `nombre_visible`). Postgres rechaza esas filas → falla la primera escritura (generar, registrar, pagar). | `lib/db/store.ts:89`, `:119`, `:138`; `lib/types.ts:51`, `:167`; `supabase/migrations/0001_esquema.sql:124`, `:183`, `:219`, `:440` | Estática. Reproducción en ejecución pendiente de un proyecto Supabase | Abierto · requiere decisión de diseño |
| H-02 | 🔴 | **El modo local no puede funcionar en Vercel.** Escribe `data/base.json` dentro de la carpeta del proyecto; en Vercel ese disco es de solo lectura (solo `/tmp` es escribible y se borra). Junto con H-01, **ningún modo de datos funciona hoy en producción.** | `lib/db/store.ts:8`, `:95-98` | Estática (por confirmar en A10/A11) | Abierto · requiere decisión de diseño |
| H-03 | 🔴 | **Lecturas truncadas en Supabase (por confirmar).** Cada tabla se lee con `select("*")` sin paginar; la API de Supabase devuelve como máximo 1 000 filas por consulta por defecto. `cuotas` y `movimientos` superan eso con ~200 clientes → saldos y KPIs calculados con datos incompletos, sin error visible. | `lib/db/store.ts:55` | Estática | Abierto (por confirmar) |
| H-04 | 🟠 | **Caché y "bloqueo" solo dentro de una instancia (por confirmar).** La base se guarda en memoria del proceso y la cola de escrituras es una promesa local. En Vercel hay varias instancias: una no ve lo que escribió otra y puede sobrescribirlo; la puesta al día no usa el `lock` de `estado_sistema` que pide el plan (5.2.8). | `lib/db/store.ts:37-38`, `:70-72`, `:103-116` | Estática | Abierto (por confirmar) |
| H-05 | 🟠 | **Registro en modo Supabase incompleto.** `signUp` solo crea el usuario de Auth; el trigger solo crea `perfiles`. No se crean `clientes` ni `billeteras` → un cliente nuevo no puede recargar ni solicitar. Los usuarios demo solo se siembran en modo local (`0002_semilla.sql` no los crea). | `lib/auth.ts:88-93`; `lib/db/store.ts:150`; `0001_esquema.sql:188-206` | Estática | Abierto |
| H-06 | 🟠 | **La puesta al día no se ejecuta al entrar.** El plan (sec. 2 y Prompt 6) pide que cualquier usuario la dispare al entrar, sin bloquear. Hoy solo existe el POST de admin y su botón; si nadie entra como admin, las cuotas no vencen y los KPIs quedan viejos. | `app/api/sistema/puesta-al-dia/route.ts:7`; `ponerAlDia(` solo se llama ahí | Estática | Abierto |
| H-07 | 🟡 | **Prueba golden incompleta.** Compara 300 probabilidades (fuera de muestra); el plan 5.1 exige las 1 000 con error < 1e-6. | `tests/golden.test.ts:54-63` | Estática | Abierto (A3) |
| H-08 | 🟠 | **Falta la prueba obligatoria de la Capa 3:** entrenar en TypeScript con UCI debe dar AUC = scikit-learn ± 0,01 (plan 5.4 y Prompt 4). | Ninguna prueba usa `lib/ml/entrenar.ts` | Estática | Abierto (A3) |
| H-09 | 🟡 | **Falta prueba automatizada de RLS** (sección 7: "un cliente no puede leer a otro"). Solo existe el documento. | `docs/RLS_PRUEBAS.md`; sin test en `tests/` | Estática | Abierto (A5) |
| H-10 | 🟡 | **No hay contador de cupo diario del LLM** visible para el admin (plan 5.6 y 6-Admin). | `lib/llm/servicio.ts` sin contador; `app/admin/page.tsx:86` | Estática (por confirmar en A6) | Abierto |
| H-11 | 🟡 | **Falta el texto obligatorio de la Capa 3** ("Prueba de consistencia sobre datos simulados. No mide precisión real…"). Hay otro texto distinto. | `components/admin/acciones-modelo.tsx:84` | Estática | Abierto (A3) |
| H-12 | 🔵 | Archivos compilados de Python versionados en Git; `.gitignore` no excluye `__pycache__/`. | `ml/scripts/__pycache__/exportar_artefactos.cpython-313.pyc`; `.gitignore` | Estática | Abierto |
| H-13 | 🔵 | Los planes dicen `docs/PLAN_MAESTRO_CONSTRUCCION.md`, pero el plan está en la raíz y hay copias duplicadas (`examen-final-plan-*.md`). | Raíz del repo | Estática | Abierto |
| H-14 | 🔵 | Cliente registrado (modo local): `dni_mask` fijo `****0000` y edad calculada solo con el año de nacimiento. | `lib/auth.ts:101-102`, `:115` | Estática | Abierto |

## Decisiones del dueño (2026-11-29)

1. **Capa de datos (H-01 a H-04):** se **ajusta el SQL al código** (IDs de texto, columnas faltantes) y se corrige la lectura paginada y el bloqueo en la base. Se mantiene Vercel + Supabase.
2. **Supabase:** proyecto **nuevo** `riesgoscore-huancayo` (ref `cvtitrvsjcbnnksowmpe`, región `sa-east-1` São Paulo, plan Free, costo $0), creado por el auditor con el conector. Sin tablas todavía: las migraciones se aplican después de corregir H-01. Claves en `.env.supabase.local` (ignorado por Git); se usan las claves nuevas `sb_publishable_…` / `sb_secret_…` porque las `anon`/`service_role` antiguas dejan de funcionar a fines de 2026.
3. **Pull requests:** GitHub CLI instalado (v2.106.0); el dueño inicia sesión con `gh auth login`.
4. **Python para A3:** entorno `.venv` con scikit-learn 1.9.1, pandas 3.1.1 y numpy 2.5.5 (misma versión de scikit-learn que usó el constructor).
