# 06 · IA generativa: robustez para la demo (Prompt A6)

- **Fecha:** 2026-11-30 (America/Lima).
- **Rama:** `auditoria-a6`, que sale de `auditoria-a5`.
- **Decisión del dueño:** **sin claves de IA por ahora.** Todo lo que se puede probar sin red se probó con un proveedor simulado. La evaluación real y las opiniones guardadas para la sustentación quedan con scripts listos.
- **Cómo se auditó:**
  - Lectura de las páginas oficiales de OpenRouter y Gemini con el navegador integrado.
  - Pruebas con `fetch` simulado.
  - Llamada real a la API en modo Supabase.
  - Revisión del panel del admin.
- **Leyenda:** ✅ cumple · 🔧 corregido en A6 (con prueba) · ⏳ pendiente de claves.

---

## 1. Resultado por punto del prompt

| Punto | Resultado |
|---|---|
| 1. Límites gratuitos y modelos vigentes | 🔧 **Los dos modelos configurados ya no funcionaban** (H-63). Límites verificados en las páginas oficiales |
| 2. Fallos simulados (sin claves, clave inválida, tiempo agotado, 429, respuesta no JSON) | 🔧 9/9 pruebas. Había un error: la opinión **nunca** usaba el respaldo Gemini (H-64) |
| 3. Caché del día y contador de cupo | 🔧 La caché funcionaba. El contador de cupo no existía (H-10) |
| 4. Calidad en 10 casos | ⏳ Script listo (`tests/auditoria/evaluar_llm.test.ts`). Necesita una clave |
| 5. Evaluación LLM vs logística en `MODELOS.md` | 🔧 **No existía** (H-65). Método implementado y probado; números ⏳ |
| 6. Modo demo con opiniones precalculadas | 🔧 Modo demo nuevo (H-66). El precálculo ⏳ necesita una clave |

---

## 2. Hallazgos

### H-63 🟠 · Los modelos por defecto ya no existen

**Evidencia** (revisada el 2026-11-30):
- `GET https://openrouter.ai/api/v1/models` tiene 472 modelos, 10 de ellos `:free`. **`deepseek/deepseek-r1-0528:free` no está.**
- La página de deprecaciones de Gemini dice: «`gemini-2.0-flash` · Shutdown date **June 1, 2026**», con reemplazo `gemini-3.6-flash`.

**Consecuencia.** Aunque se configuraran claves, OpenRouter respondería que el modelo no existe y Gemini fallaría. La IA no habría funcionado en la sustentación.

**Corrección.**
- Modelos nuevos por defecto:
  - OpenRouter: `google/gemma-4-31b-it:free`, con `google/gemma-4-26b-a4b-it:free` de respaldo (parámetro `models` de OpenRouter).
  - Gemini: `gemini-3.5-flash-lite` (gratuito y sin fecha de apagado).
- Se actualizaron el código, `.env.example` y las dos líneas de modelo de `.env.local`.
- Se pide JSON directamente a cada proveedor.

**Límites verificados:**
- **OpenRouter `:free`:** 20 pedidos por minuto y **50 por día** sin créditos (1 000 por día con ≥ 10 créditos). Coincide con el plan.
- **Gemini:** la página oficial ya no publica la tabla del plan gratuito, que depende del proyecto y se ve en AI Studio. Se usa un tope interno de 100 por día (configurable).

### H-64 🟠 · La segunda opinión nunca usaba el respaldo

**Evidencia.** `segundaOpinion` (`lib/llm/servicio.ts`) hacía `orden = modoDoble ? proveedores : proveedores.slice(0, 1)`. Sin modo doble solo se intentaba OpenRouter: si fallaba, no se probaba Gemini, aunque el plan 5.6 pide el respaldo. El resumen y el chat sí lo hacían.

**Corrección.** Se prueban los proveedores en orden hasta conseguir una opinión válida. La prueba «clave inválida (401) → responde Gemini» falla con el código anterior.

### H-10 🟡 · Faltaba el contador de cupo (abierto desde A0; parcial en A5)

**Corrección:**
- Cada pedido HTTP real a un proveedor queda en la bitácora (`llamada_llm`), con su resultado (`lib/llm/cupo.ts`).
- El panel del admin muestra el cupo usado hoy de cada proveedor, con su modelo, las consultas de la demo y cuántas opiniones guardadas hay.
- Un proveedor que llegó a su cupo se **salta** y se usa el respaldo, en vez de recibir errores 429.
- Todo se guarda en **una sola** escritura al final de la consulta.

### H-65 🟡 · No existía la evaluación LLM vs logística

**Evidencia.** `docs/MODELOS.md` §8 decía «otro agente completará los proveedores». No había ningún script ni números.

**Corrección.** `lib/llm/evaluacion.ts` implementa:
- muestra **estratificada** de los 300 créditos de prueba del C2;
- **lotes de 10** casos por pedido, para que 60 casos cuesten 6 pedidos;
- comparación en los **mismos** casos: AUC, exactitud, recall, precisión, costo y acuerdo.

La lógica está probada con un proveedor simulado (`tests/ia-evaluacion.test.ts`, 4/4): si el proveedor copia a la logística, sale el mismo AUC y 100 % de acuerdo, y un lote inválido no inventa predicciones. ⏳ La corrida real se hace con `RS_EVALUAR_LLM=1`.

### H-66 🟡 · Sin modo demo para la sustentación

**Evidencia.** Las opiniones solo se reutilizaban **el mismo día** (caché). Al día siguiente, sin cupo o sin clave, la pantalla quedaba en «IA no disponible».

**Corrección.** Si hoy no hay clave o cupo, o el proveedor falla, se muestra la **última opinión válida guardada** de esa solicitud, con el mensaje «Opinión guardada el AAAA-MM-DD (modo demo: …)». Nunca se inventa una, y las filas con error no cuentan. ⏳ Para llenarla se usa `RS_PRECALCULAR_OPINIONES=1`, que guarda opiniones del cliente demo, de las pendientes y de cada banda.

### Hallazgos menores corregidos

- **Mensaje sin claves:** ahora dice «IA generativa no disponible (sin claves en este servidor)» o «(se agotó el cupo gratuito de hoy)», según el caso.
- **Resumen compartido:** el texto que se envía a la IA se arma en una sola función (`lib/llm/entrada.ts`). Así la pantalla y el precálculo mandan exactamente lo mismo, sin nombres, DNI ni correos.

---

## 3. Lo que ya estaba bien

- **Tiempo y reintentos:** 12 s por pedido y 1 reintento solo para 429, 5xx o errores de red. La clave de Gemini viaja en una cabecera.
- **Validación:** el JSON se valida con zod. Una respuesta inválida se descarta y no se guarda.
- **Caché:** la misma opinión no se vuelve a pedir el mismo día.
- **Inyección:** la protección y la lista blanca del chat ya se probaron en A5.
- **El ML sigue solo:** con la IA caída, la API de opinión responde **200** con el aviso. Se probó por HTTP en modo Supabase.

## 4. Verificación

- `tests/ia-robustez.test.ts`, 9 pruebas:
  - sin claves;
  - 401 → Gemini;
  - 429 dos veces → Gemini;
  - tiempo agotado en ambos → aviso;
  - respuesta no JSON → se descarta;
  - modelos vigentes y JSON;
  - caché del día;
  - proveedor agotado → respaldo;
  - modo demo.
- `tests/ia-evaluacion.test.ts`: 4 pruebas. `tests/ia-seguridad.test.ts` (A5): 3 pruebas, siguen en verde.
- **Navegador integrado:** el panel del admin muestra el cupo de hoy (OpenRouter 0/50 y Gemini 0/100, con sus modelos) y «Consultas a la IA de toda la demo hoy: 1/150».
- `npm test`: 21 archivos y 115 pruebas en verde. Lint y tipos sin errores, y el build es correcto.

## 5. Para completar A6 cuando haya claves (⏳)

1. Crear una clave gratuita en openrouter.ai y/o en aistudio.google.com y pegarla **tú** en `.env.local`: `OPENROUTER_API_KEY=` y/o `GEMINI_API_KEY=`. Para la app publicada, también en las variables de entorno de Vercel.
2. Evaluar:

   ```powershell
   $env:RS_EVALUAR_LLM = "1"; npx vitest run tests/auditoria/evaluar_llm.test.ts
   ```

   Usa unos 16 pedidos y copia los números a `docs/MODELOS.md` §8.3.
3. Guardar opiniones para la sustentación:

   ```powershell
   $env:RS_PRECALCULAR_OPINIONES = "1"; npx vitest run tests/auditoria/precalcular_opiniones.test.ts
   ```

   Usa unos 12 pedidos.

## 6. Archivos tocados

- **Nuevos:**
  - `lib/llm/cupo.ts`
  - `lib/llm/evaluacion.ts`
  - `lib/llm/entrada.ts`
  - `tests/ia-robustez.test.ts`
  - `tests/ia-evaluacion.test.ts`
  - `tests/auditoria/evaluar_llm.test.ts`
  - `tests/auditoria/precalcular_opiniones.test.ts`
- **Modificados:**
  - `lib/llm/proveedores.ts`, `lib/llm/servicio.ts`
  - `app/api/ia/chat`, `app/api/ia/opinion`, `app/api/ia/resumen`
  - `app/admin/page.tsx`
  - `components/admin/prueba-ia.tsx`
  - `.env.example`
- **Documentos:**
  - `docs/MODELOS.md` §8
  - `docs/DESPLEGAMIENTO.md`, `docs/ARQUITECTURA.md`
  - `docs/auditoria/06_llm.md`
  - `docs/auditoria/ESTADO.md`
