# Arquitectura de RiesgoScore Huancayo

> **Prototipo académico · Universidad Continental · No es un canal oficial de Caja Huancayo · Clientes y movimientos simulados.**

Este documento describe **lo que está implementado**, no un diseño idealizado. El código fuente de referencia es `PLAN_MAESTRO_CONSTRUCCION.md`; cada desviación está justificada en `docs/SUPUESTOS.md`.

---

## 1. Vista general

```mermaid
flowchart LR
  subgraph Fuentes
    R1[Memoria Anual 2025 / PCR / tarifario V18\nparámetros reales]
    R2[UCI South German Credit\n1 000 créditos reales]
  end
  subgraph Python offline
    N1[EF_Modelos_y_Exportacion.ipynb\nlogística + K-Means + comparación]
    N2[ml/artifacts/*.json\ngolden_predicciones.csv]
  end
  subgraph Next.js 16 (App Router)
    G[Generador + puesta al día]
    M[Motor ML en TypeScript]
    L[Servicio LLM opcional\nOpenRouter → Gemini]
    UI[UI por roles: cliente / analista / admin]
    X[Exportador estrella → ZIP]
    A[Autenticación con cookie firmada]
  end
  D[(Almacenamiento\nmodo local: data/base.json\nmodo remoto: Supabase Postgres)]
  P[Power BI Desktop]

  R1 -->|config/parametros.json| G
  R2 --> N1 --> N2 --> M
  G --> D
  M --> D
  L --> D
  A --> UI
  UI --> D
  D --> X --> P
```

**Principio central:** la predicción se calcula **en el servidor** con los coeficientes exportados del C2. El navegador nunca recibe `destino_latente` ni los secretos de proveedores de IA.

---

## 2. Componentes

| Capa | Archivos clave | Responsabilidad |
|---|---|---|
| Configuración | `config/parametros.json`, `lib/config.ts` | Un solo JSON con cada número envuelto como `{ valor, origen, fuente|justificacion }`. El adaptador lo aplana para el generador y la UI sin perder trazabilidad. |
| Persistencia | `lib/db/store.ts`, `lib/types.ts`, `data/base.json` | Mismo contrato `Database` para los dos modos.Lectura/escritura atómica y con bloqueo en modo local; adaptador Supabase con `service_role` en modo remoto. |
| Autenticación | `lib/auth.ts`, `lib/seguridad.ts`, `app/api/auth/*` | Cookie HTTP-only firmada con `jose`; contraseñas con salt + **scrypt** (`node:crypto`). Sin `AUTH_SECRET` la app falla explícitamente: no hay secreto por defecto. Protección en layouts y rutas API (no en middleware). |
| ML | `lib/ml/artifacts.ts`, `predict.ts`, `entrenar.ts` | Logística del C2 (sigmoide + calibración), K-Means por centroides, reentrenamiento demostrativo que **no sobrescribe** los artefactos oficiales. |
| Generador | `lib/generador/{prng,amortizacion,cartera,kpis,ponerAlDia}.ts` | PRNG determinista por semilla, cronograma francés, cartera 2025→hoy, KPIs diarios y proyección idempotente. |
| IA | `lib/llm/{proveedores,servicio}.ts`, `app/api/ia/*` | Opinión convalidable, resumen y chat. Degrada con aviso si no hay clave: el ML sigue funcionando. |
| Exportación | `lib/export/estrella.ts`, `app/api/admin/exportar` | Modelo estrella validado (claves primarias únicas y foreign keys existentes) empaquetado en ZIP. |
| UI | `app/**`, `components/**` | Banner permanente de prototipo, portada con cifras rotuladas, tres portales y visor de documentación Markdown. |

---

## 3. Flujo de datos

1. **Generación:** el admin elige clientes (50–300), semilla y `pi_objetivo`. `generarCorrida` muestrea productos según la mezcla real remapeada (S-01), perfiles UCI remuestreados y montos log-normales anclados al ticket real de S/ 14 124. Cada billetera nace en cero y recibe ingreso, egreso y recarga en fechas coherentes.
2. **Cronogramas:** `amortizacion.ts` aplica el método francés con la TEA media del rango tarifario V18 (S-14). Ningún pago precede al desembolso; los egresos sin fondos se omiten para que el saldo nunca sea negativo.
3. **Puesta al día:** `ponerAlDia` avanza día a día en lotes de 60, registra pagos/impagos y recalcula `kpi_diario`. Es idempotente: si no hay días pendientes no reescribe nada.
4. **Evaluación:** `predict.ts` reconstruye las 60 columnas del artefacto en orden exacto, estandariza numéricas, aplica coeficientes y sigmoide, y calibra con `pi_origen = 0,30` → `pi_objetivo = 0,044`. La banda usa `≤ 0,15` / `≤ 0,50` como en el notebook.
5. **Decisión:** el analista aprueba/observa/rechaza y envía recordatorios. El servidor guarda la bitácora; el `destino_latente` nunca entra en la respuesta.
6. **IA opcional:** si hay clave, el proveedor devuelve JSON validado con Zod; se guarda la opinión y si coincide con la banda del ML. Sin clave, el panel avisa y muestra solo la predicción oficial.
7. **Exportación:** `exportarEstrella` produce 5 hechos y 8 dimensiones en CSV dentro de `powerbi_export_YYYYMMDD.zip`.

---

## 4. Modos de almacenamiento

| Modo | Activación | Ventaja | Límite |
|---|---|---|---|
| **Local (por defecto)** | Variables de Supabase vacías | Funciona sin red, sin proyecto remoto; ideal para la demo académica | Un solo proceso; `data/base.json` está ignorado por Git |
| **Supabase** | `NEXT_PUBLIC_SUPABASE_URL` + `NEXT_PUBLIC_SUPABASE_ANON_KEY` + `SUPABASE_SERVICE_ROLE_KEY` | RLS por rol, concurrencia y Auth reales | Requiere proyecto activo y migraciones aplicadas; el proyecto actual está pausado |

La selección ocurre en `lib/db/store.ts` (`modoSupabase`). **No se aplicaron migraciones a ningún proyecto remoto**; las tres migraciones se validaron en un Postgres local temporal con un shim de `auth.uid()`.

### Variables de entorno

Copia `.env.example` a `.env.local` y completa solo lo necesario:

| Variable | Uso | Secretos |
|---|---|---|
| `AUTH_SECRET` | Firma de la cookie del **modo local** (con Supabase firma Supabase Auth) | **Obligatoria en modo local** (mín. 32 caracteres aleatorios; sin fallback) |
| `DEMO_PASSWORD` | Crea los tres usuarios demo **solo si existe** | Sí, definida por el docente; no aparece en el repo |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Cliente Supabase | Públicas |
| `SUPABASE_SERVICE_ROLE_KEY` | Generador, puesta al día, columna protegida | **Solo servidor**; nunca con prefijo `NEXT_PUBLIC_` |
| `OPENROUTER_API_KEY`, `OPENROUTER_MODEL` | Proveedor IA primario | Sí |
| `GEMINI_API_KEY`, `GEMINI_MODEL`, `LLM_MODO_DOBLE` | Proveedor alterno / comparación | Sí |
| `OPENROUTER_LIMITE_DIARIO`, `GEMINI_LIMITE_DIARIO` | Cupo diario por proveedor (auditoría A6) | Sí |
| `CRON_SECRET` | Protege la tarea diaria de Vercel `/api/sistema/cron` (auditoría A10) | **Solo servidor** |
| `NEXT_PUBLIC_APP_URL` | Encabezado `HTTP-Referer` hacia OpenRouter | No |

La zona horaria no es una variable de entorno: `zona_horaria` en `config/parametros.json` (America/Lima). La región de Vercel (`gru1`) y la tarea diaria están en `vercel.json`.

---

## 5. Seguridad

- **Tres roles:** `cliente`, `analista`, `admin`. Las rutas `/cliente/*`, `/analista/*` y `/admin/*` verifican la sesión en el servidor; las API usan `autorizar([...])`.
- **Aislamiento local:** cada consulta de cliente filtra por `cliente_id` de la sesión. En Supabase, las policies RLS hacen lo mismo con `auth.uid()` y un helper `SECURITY DEFINER` sin recursión.
- **Etiqueta latente:** `destino_latente` es un secreto de la simulación. No se envía a cliente/analista, no se usa en alertas ni en prompts de IA, y no tiene `GRANT` para `authenticated` en SQL. Tampoco se exporta al ZIP.
- **Secretos:** solo en `.env.local` (ignorado por Git). El visor `/docs` lee archivos de una whitelist, nunca rutas construidas con texto de la URL.
- **Prompt injection:** los datos del resumen de IA viajan entre etiquetas `<DATOS>` y el prompt indica explícitamente que son información, no instrucciones. La salida se valida con Zod antes de guardarse.

---

## 6. Estructura de carpetas

```text
app/                 Rutas y APIs (Next.js App Router)
components/          UI reutilizable, formularios y visor Markdown
config/              parámetros.json con origen de cada valor
data/                base.json local (ignorado por Git)
docs/                Documentación versionada (visible en /docs)
lib/                 Adaptadores, ML, generador, IA y exportación
ml/scripts/          Exportador de artefactos desde el C2
ml/artifacts/        JSON oficiales consumidos por TypeScript
ml/golden/          Predicciones de referencia (1 000 créditos UCI)
supabase/migrations 0001 esquema · 0002 semilla · 0003 sincronización
tests/              8 archivos / 34 pruebas (Vitest)
```

---

## 7. Decisiones que conviene recordar

- Las métricas oficiales del C2 **no se tocan**: AUC CV `0,804 ± 0,037`, AUC prueba `0,731`, umbral `0,15`, matriz `107/103/18/72`, bandas `415/332/253`, segmentos `287/516/197`.
- En `golden_predicciones.csv`, solo las 300 filas de `Prueba` son reproducibles con los coeficientes finales; las 700 de `Entrenamiento` conservan `p_cv` de validación cruzada. Es una decisión deliberada, documentada en `docs/MODELOS.md`.
- El reentrenamiento de `/admin/modelos` crea un registro `activo = false`; **no reemplaza** `ml/artifacts`.
- La mora simulada es una simplificación (S-19) y no es comparable con el indicador SBS. Ver `docs/KPIS.md`.

---

## 8. Verificación del repositorio

Ejecutado el 2026-11-29 en Node v25.8.1:

| Comando | Resultado |
|---|---|
| `npm test` | 8 archivos, 34 pruebas pasadas |
| `npm run typecheck` | sin errores |
| `npm run lint` | sin errores ni avisos |
| `npm run build` | compilación correcta, 38 rutas generadas |

Los artefactos se pueden regenerar con `npm run ml:export` (requiere Python 3.13 y scikit-learn 1.9.1). El script valida las cifras del C2 antes de escribir y se detiene si hay discrepancia.
