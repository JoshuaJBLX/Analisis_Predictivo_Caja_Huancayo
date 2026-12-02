# 00 · Inventario del auditor (Prompt A0)

- **Fecha:** 2026-11-29 (America/Lima)
- **Auditor:** segundo agente (Claude Code). No construyó el sistema.
- **Rama de trabajo:** `auditoria` (creada desde `main` @ `c601a28`).
- **Fuente de verdad:** `PLAN_MAESTRO_CONSTRUCCION.md` (está en la **raíz** del repo, no en `docs/`; ver H-13).

> Este informe reemplaza el inventario "resumido" que dejó el agente constructor. Aquí todo lo marcado como hallazgo tiene archivo y línea. Lo que todavía no se pudo reproducir en ejecución dice **"por confirmar"**.

---

## 1. Qué debe hacer el sistema y cómo se evalúa (10 líneas)

1. Es un prototipo web "2 en 1" para Caja Huancayo: **motor de datos** (cartera simulada coherente desde el 1-ene-2025 hasta hoy) + **motor de analítica** (predicción de riesgo).
2. El modelo oficial es la **regresión logística del C2** (UCI South German Credit): AUC CV 0,804 ± 0,037, AUC prueba 0,731, umbral de negocio 0,15, bandas Bajo/Medio/Alto; más **K-Means k=3** para segmentar.
3. Un **LLM gratuito** (OpenRouter → Gemini de respaldo) da una **segunda opinión**, un resumen de cartera y un chat con lista blanca de intenciones; si falla, el ML sigue funcionando.
4. Tres roles: **Cliente** (billetera, cajero simulado, solicitar, pagar cuotas), **Analista** (KPIs, bandeja, alertas ≤ 7 días, recordatorios, IA) y **Admin** (generador 50–300, puesta al día, modelos, IA, exportación, bitácora).
5. Arquitectura: Next.js en **Vercel** + **Supabase** (Postgres = OLTP, Auth, RLS) + exportación en **estrella/constelación (OLAP)** para Power BI.
6. Objetivo de negocio: bajar la mora de **4,44 % (PCR, jun-26)** a **≤ 4,0 %** (meta propuesta por el grupo), aprobando mejor y cobrando antes del vencimiento.
7. Honestidad obligatoria: cifra real = con fuente; lo demás = **simulado/supuesto** rotulado; banner fijo de prototipo académico en todas las pantallas.
8. Se evalúa con 5 criterios × 4 pts = 20: (1) problema cuantificado, (2) modelo dimensional y OLTP/OLAP, (3) KPIs con fórmula y meta, (4) **IA funcional, integrada y validada**, (5) **algoritmo justificado** frente a alternativas, con hiperparámetros, métricas y limitaciones.
9. Este sistema cubre sobre todo los criterios **4 y 5**, y refuerza el **2** (OLTP en la app, OLAP en la exportación).
10. El docente abrirá la **URL pública** y lo probará él mismo: debe funcionar al 100 %, sin pantallas vacías y sin que nadie lo "despierte".

---

## 2. Entorno de esta laptop

| Herramienta | Versión detectada | ¿Hace falta? |
|---|---|---|
| Sistema operativo | Windows 11 Home (10.0.26200) | ✅ |
| Terminal | PowerShell 5.1 + Git Bash | ✅ |
| Node.js | v24.14.0 (el proyecto pide ≥ 20.9) | ✅ |
| npm | 11.9.0 | ✅ |
| Git | 2.53.0 (usuario y correo configurados) | ✅ |
| Python | 3.14.0 | ✅ |
| scikit-learn / pandas / numpy | **No instalados** | ⚠️ Necesarios en **A3** para reproducir las métricas del C2 |
| GitHub CLI (`gh`) | **No instalado** | ⚠️ Necesario para crear pull requests desde la terminal (o se crean en la web) |
| Supabase CLI | No instalado | Opcional (las migraciones se pueden aplicar desde el editor SQL web) |
| Vercel CLI | No instalado | Opcional (el despliegue se puede hacer desde la web de Vercel) |

**Nada se instaló todavía.** Cada instalación espera la confirmación del dueño del proyecto.

---

## 3. Repositorio

- Clonado en la carpeta del proyecto final. Rama `auditoria` creada desde `main`.
- `npm install`: 462 paquetes, **0 vulnerabilidades** (solo aviso de que ESLint 9 ya no tiene soporte).
- `npx vitest run`: **8 archivos, 34 pruebas, todas en verde** (ejecutado por el auditor).
- `lint`, `typecheck` y `build` se ejecutan en **A1**.
- `.env.local`: **no existe todavía**. Para el modo local bastan `AUTH_SECRET` y `DEMO_PASSWORD`.

### 3.1 Árbol (resumen)

```text
00_PARA_SUBIR/ 01_Datos/ 02_Colab/ 03_PowerBI/ 04_Documentacion/ _recursos/   ← material del C2 (no se toca)
app/          páginas (público, cliente/, analista/, admin/, docs/, fuentes/) y api/
components/   UI por rol, formularios, visor Markdown
config/       parametros.json (cada valor con "origen")
docs/         ARQUITECTURA, DESPLEGAMIENTO, FUENTES, GUIA_DOCENTE, KPIS, MODELOS, POWERBI, RLS_PRUEBAS, SUPUESTOS, auditoria/
lib/          auth, db/store, ml/, generador/, llm/, export/, seguridad, config, types
ml/           EF_Modelos_y_Exportacion.ipynb, scripts/, artifacts/*.json, golden/golden_predicciones.csv
supabase/     migrations/0001–0004 + README
tests/        8 archivos Vitest
```

### 3.2 Dependencias

- **Producción:** next 16.4.6, react / react-dom 19.3.1, @supabase/supabase-js 2.119, @supabase/ssr 0.8, jose 6 (sesiones firmadas del modo local), jszip 3 (zip de Power BI), recharts 3, zod 4, lucide-react.
- **Desarrollo:** typescript 5.9, eslint 9 + eslint-config-next, tailwindcss 4, vitest 4.

### 3.3 Rutas de la app

| Tipo | Rutas |
|---|---|
| Públicas | `/`, `/login`, `/registro`, `/fuentes`, `/docs`, `/docs/[archivo]` |
| Cliente | `/cliente`, `/cliente/billetera`, `/cliente/solicitar`, `/cliente/cuotas`, `/cliente/notificaciones`, `/cliente/perfil` |
| Analista | `/analista`, `/analista/solicitudes`, `/analista/cartera` |
| Admin | `/admin`, `/admin/generar`, `/admin/modelos`, `/admin/exportar` |
| API (18) | `auth/login`, `auth/logout`, `registro`, `cliente/{perfil,recarga,solicitud,pagar,notificaciones}`, `analista/{decision,recordatorio}`, `ia/{opinion,resumen,chat}`, `admin/{generar,exportar,modelo/activar,modelo/reentrenar}`, `sistema/puesta-al-dia` |

- Protección: los `layout.tsx` de cada rol redirigen a `/login` si el rol no corresponde; cada API llama a `autorizar([...roles])` (`lib/api.ts:6`). No hay `middleware`/`proxy` (no es obligatorio; se revisa en A5).

### 3.4 Datos: dos modos de almacenamiento

- **Modo local** (por defecto): toda la base vive en `data/base.json` (ignorado por Git) y se escribe en disco (`lib/db/store.ts:8`, `:95-98`). Las sesiones se firman con `AUTH_SECRET` (cookie `rs_sesion`).
- **Modo Supabase** (si hay las 3 variables): lee **todas** las tablas a memoria y guarda con `upsert` las filas que cambiaron (`lib/db/store.ts:51-100`). Auth con Supabase.

### 3.5 Tablas y migraciones (`supabase/migrations/`)

| Migración | Contenido |
|---|---|
| `0001_esquema.sql` (842 líneas) | 18 tablas: las 16 del plan (4.1) + `bandas_riesgo` y `segmentos_cartera`; enums, índices, trigger `handle_nuevo_usuario`, funciones `private.rol_actual()`, RLS activado en todas y ~45 políticas |
| `0002_semilla.sql` | Catálogo (productos, bandas, segmentos), fila de `estado_sistema`, modelo oficial. **Sin usuarios demo** |
| `0003_sincronizar_parametros.sql` | Ajuste de parámetros con `config/parametros.json` |
| `0004_endurecer_permisos.sql` | Revocaciones de permisos |

Estado remoto (según README): proyecto Supabase **pausado**, migraciones **no aplicadas**; Vercel **no desplegado**.

### 3.6 Pruebas existentes (34)

| Archivo | Qué cubre |
|---|---|
| `amortizacion.test.ts` (6) | Suma de capital = monto, tasa del periodo desde la TEA, frecuencias cortas, calibración a priori |
| `config.test.ts` (4) | Todo número con origen, mezcla de productos = 100 %, fechas sin desfase de zona |
| `export.test.ts` (2) | Zip con 5 hechos + 8 dimensiones + LEEME; rechaza claves duplicadas/huérfanas |
| `golden.test.ts` (4) | 1 000 filas en el CSV; **300** probabilidades fuera de muestra < 1e-6; bandas y segmentos; métricas oficiales |
| `kpis.test.ts` (3) | Cálculo de mora/atrasos, idempotencia, cartera vacía |
| `mejoras.test.ts` (7) | Bandas, Fisher-Yates, sesiones firmadas, export tri-estado y FK huérfanas |
| `prng.test.ts` (4) | PRNG con semilla |
| `simulacion.test.ts` (4) | Determinismo, idempotencia de la puesta al día, fechas y saldos |

### 3.7 Documentos en `docs/`

`ARQUITECTURA.md`, `DESPLEGAMIENTO.md`, `FUENTES.md`, `GUIA_DOCENTE.md`, `KPIS.md`, `MODELOS.md`, `POWERBI.md`, `RLS_PRUEBAS.md`, `SUPUESTOS.md` + `README.md` en la raíz. Los 8 que pide la sección 7 están presentes (su contenido se audita en A3, A7 y A8).

---

## 4. Comparación con el plan (secciones 3, 4, 6 y 7)

Leyenda: **Existe** = está y a simple vista cumple · **Parcial** = está pero incompleto o con un problema · **Falta** = no está. Lo que necesita prueba en ejecución se confirma en el prompt indicado.

### Sección 3 · Arquitectura

| Elemento | Estado | Evidencia / comentario |
|---|---|---|
| Next.js App Router + TypeScript | Existe | `app/`, `tsconfig.json` |
| Supabase Postgres + Auth como base real | **Parcial** | Es "opcional" y el código no coincide con el esquema SQL (H-01) |
| Despliegue en Vercel | **Falta** | README §6: no desplegado. Además, el modo local no puede escribir en Vercel (H-02) |
| Motor ML en TypeScript con artefactos de Colab | Existe | `lib/ml/predict.ts`, `ml/artifacts/*.json` |
| Notebook nuevo `EF_Modelos_y_Exportacion.ipynb` | Existe | `ml/` (contenido en A3) |
| Servicio LLM OpenRouter → Gemini | Existe | `lib/llm/proveedores.ts`, `lib/llm/servicio.ts` (robustez en A6) |
| Exportador estrella CSV | Existe | `lib/export/estrella.ts` |
| Claves solo en el servidor | Existe (por confirmar en A5) | `.env.example` sin valores; solo URL y anon con prefijo público |
| Procesos largos en lotes según límite de Vercel | **Parcial** | Solo las rutas de IA declaran `maxDuration`; generador y puesta al día no (A10) |

### Sección 4 · Modelo de datos

| Elemento | Estado | Evidencia / comentario |
|---|---|---|
| 16 tablas OLTP de 4.1 en SQL | Existe | `0001_esquema.sql` |
| Coherencia SQL ↔ código | **Parcial (🔴)** | Tipos de ID y columnas distintas (H-01) |
| RLS por rol | Existe (por confirmar) | Políticas en `0001_esquema.sql`; no se ha probado en una base real |
| `destino_latente` solo en servidor | Existe (por confirmar en A5) | No aparece en export ni en UI a simple vista |
| OLAP: 5 hechos + dimensiones, `dim_fecha` continua, `LEEME.txt` | Existe | `lib/export/estrella.ts`, `tests/export.test.ts` (validación completa en A8) |
| KPIs de 4.3 con fórmula, línea base y meta | **Parcial** | `lib/generador/kpis.ts` y panel del analista; falta confirmar los 9 KPIs y la definición de mora (A2/A7) |

### Sección 6 · Pantallas

| Rol | Pantalla | Estado | Comentario |
|---|---|---|---|
| Público | Inicio, login, registro, "Fuentes y supuestos", banner | Existe | Banner en `app/layout.tsx:40` |
| Cliente | Inicio, billetera + cajero, solicitar (cuota estimada + perfil 5.3), cuotas y pago, notificaciones | Existe | Flujo completo se prueba en A2 |
| Cliente | Registro nuevo en modo Supabase | **Parcial** | No crea cliente ni billetera (H-05) |
| Analista | Panel de KPIs con evolución desde ene-2025 | Parcial | "Panel de mora y decisiones"; falta confirmar los 9 KPIs (A2) |
| Analista | Bandeja (prob, banda, segmento, factores, decisión) | Existe | `/analista/solicitudes` |
| Analista | Cartera + ficha de cliente | Existe | `/analista/cartera` |
| Analista | Alertas ≤ 7 días con regla de riesgo 5.5 | Parcial | Sección "Cuotas próximas y vencidas"; regla por verificar (A2) |
| Analista | Recordatorio individual y masivo | Parcial | La API acepta hasta 100 cuotas; falta ver el botón masivo en la UI (A2) |
| Analista | IA: segunda opinión, resumen, chat | Existe | `components/analista/panel-ia.tsx` (A6) |
| Admin | Generador 50–300 con estimación e historial | Existe | `/admin/generar`; "progreso por lotes" por verificar |
| Admin | Estado del sistema + "Poner al día ahora" | Existe | `/admin` |
| Admin | Modelos: oficial, comparación, reentrenar | Parcial | Falta el texto obligatorio literal de 5.4 (H-11) |
| Admin | Panel IA: proveedor, modo doble, **cupo usado**, probar conexión | Parcial | No se encontró contador de cupo (H-10) |
| Admin | Exportar a Power BI | Existe | `/admin/exportar` |
| Admin | Bitácora (con filtros, Prompt 10) | Parcial | Solo "Bitácora reciente" en `/admin` |
| Todos | Puesta al día automática al entrar | **Falta** | Solo la dispara el admin (H-06) |

### Sección 7 · Definition of Done

| Elemento | Estado | Comentario |
|---|---|---|
| `test` | Existe | 34/34 en verde |
| `lint`, `typecheck`, `build` | Por confirmar | Se ejecutan en A1 |
| Prueba golden TS = Python | Parcial | Compara 300 probabilidades, el plan pide las 1 000 (H-07) |
| Amortización, determinismo, idempotencia, fechas, saldos, exportación | Existe | Ver 3.6 |
| Prueba automatizada de RLS | **Falta** | Solo el documento `RLS_PRUEBAS.md` (H-09) |
| Prueba Capa 3 (AUC TS = scikit-learn ± 0,01) | **Falta** | No hay prueba de `entrenarLogistica` (H-08) |
| Documentos de `docs/` y README | Existe | Contenido se audita en A3, A7, A8 |

---

## 5. Hallazgos de esta etapa

El detalle, la severidad y el estado de cada uno están en [`ESTADO.md`](ESTADO.md). Los dos más graves:

- **H-01 🔴:** el modo Supabase no puede guardar nada porque el esquema SQL usa IDs numéricos autogenerados y el código escribe IDs de texto (UUID), además de columnas que no existen en SQL.
- **H-02 🔴:** el modo local escribe en `data/base.json`, y en Vercel el disco es de solo lectura. **Hoy ninguno de los dos modos puede funcionar en producción.**

Arreglar esto cambia el diseño de la capa de datos, así que (regla 3 del auditor) **se pregunta al dueño antes de corregir**.
