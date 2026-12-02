# 11 · Despliegue y verificación en producción (Prompt A11)

- **URL final:** **https://riesgoscore-huancayo.vercel.app**
- **Fecha:** 2026-12-01, de 20:10 a 20:45 en Lima (2026-12-02, de 01:10 a 01:45 UTC).
- **Rama:** `auditoria-a11`, que sale de `main` después de unir las PR #1–#11 de la auditoría.
- **Cuenta y plan:** cuenta de Vercel del dueño (`75220834-cloud`), plan **Hobby**. Se despliega con la CLI desde la laptop (`vercel deploy --prod`), porque el repositorio es de JoshuaJBLX y solo su dueño puede conectarlo a Vercel para despliegue automático.
- **Base de datos:** Supabase `riesgoscore-huancayo` (São Paulo, Free).
- **Cómo se verificó:**
  - Recorrido de `docs/GUIA_DOCENTE.md` en el navegador integrado, con los 3 usuarios demo y una sesión nueva sin cookies (equivale a una ventana de incógnito).
  - Recorrido automático con Playwright de las 18 pantallas y la página 404 a 375 px (celular) y 1 280 px, con contextos nuevos por rol.
  - `curl` a las rutas públicas.
  - Registros de Supabase (`query_logs`) y CLI de Vercel.
- **Leyenda:** ✅ funciona · ❌ no se pudo probar · ⚠️ funciona con observación · 🔧 corregido en A11.

---

## 1. Preparación y despliegue

| Paso | Resultado |
|---|---|
| Unir las PR #1–#11 en `main` (merge commit, en orden) | ✅ `main` = `4069032`, idéntico a lo auditado. ⚠️ Al borrar la rama `auditoria` por API, GitHub **cerró** la PR #2 en vez de reapuntarla a `main`. Se restauró la rama, se reabrió la PR, se reapuntó a `main` y se unió. Las demás se reapuntaron antes de unir y las ramas se borraron al final. Sin pérdida de cambios |
| Proyecto en Vercel | ✅ `riesgoscore-huancayo`. 🔧 La CLI lo creó con *Framework: Other* y Node 26: `vercel.json` → `"framework": "nextjs"` y `package.json` → `"engines": { "node": "24.x" }` (H-94) |
| Archivos que no se suben | 🔧 `.vercelignore`: secretos (`.env*`), `.venv`, `data/`, `contingencia/`, pruebas y material del C2 que la app no usa |
| `.gitignore` tocado por `vercel link` | 🔧 Había agregado `.env*`, que ocultaba `.env.example`. Queda solo `.vercel` (H-95) |
| Variables de entorno | ✅ 6 cargadas por el dueño con `scripts/cargar-variables-vercel.ps1`, sin mostrar valores: 4 como *Secret* y 2 `NEXT_PUBLIC_` como *Config*. Más `NEXT_PUBLIC_APP_URL` (pública). La primera versión del script se detenía con un aviso de la CLI y se corrigió |
| Despliegue | ✅ 2 despliegues de producción (`READY`). Sin errores de build |
| Región de las funciones | ✅ `gru1`. La cabecera `X-Vercel-Id` termina en `…::gru1::…` y Supabase registra todas las consultas desde `GRU`. Cierra H-26 |
| Cabeceras de seguridad | ✅ `X-Frame-Options: DENY`, `CSP frame-ancestors 'none'`, `Strict-Transport-Security` |

## 2. Recorrido de la guía docente (A11.1)

| Caso | Resultado | Evidencia |
|---|---|---|
| Portada, banner, `/fuentes`, `/docs` | ✅ | 200 en todas |
| 404 en español | ✅ | `/no-existe` y `/docs/NO_EXISTE.md` → 404 con «Página no encontrada» |
| Acceso demo de un clic (3 roles) | ✅ | Cliente, analista y admin entran sin escribir contraseña |
| **Cliente** · resumen | ✅ | Saldo, cuotas, notificaciones y última evaluación |
| Cliente · cajero simulado (recarga S/ 100) | ✅ | «Recarga simulada confirmada. Nuevo saldo: S/ 4,993.12»; movimiento «+ S/ 100.00» |
| Cliente · solicitar crédito (S/ 5 000, 12 meses) | ✅ | Banda **Bajo**, prob. bruta 2,8 %, calibrada 1,2 %, segmento, factores que suben y bajan |
| Cliente · pagar cuota | ✅ | Cuota #42 → «pagada» |
| Cliente · notificaciones y perfil UCI | ✅ | 2 notificaciones (pago y recarga) con hora de Lima; perfil sin etiqueta latente |
| **Analista** · solicitud del cliente | ✅ | Aparece como 1 de 417 pendientes; aprobada con motivo |
| Analista · efecto de la decisión | ✅ | La ficha muestra el préstamo nuevo «Pequeña empresa · S/ 5,000 · 12 cuotas» |
| Analista · alertas y recordatorio | ✅ | «Recordatorios enviados: 1»; la fila pasa a «Enviado» |
| Analista · filtros, páginas y ficha | ✅ | 486 alertas en 20 páginas, 1 973 cuotas en 40 páginas, ficha de un cliente |
| `destino_latente` nunca llega al navegador | ✅ | Ausente del HTML de la cartera |
| **Admin** · panel y «Poner al día» | ✅ | «Datos al día de hoy · 0 días procesados» (idempotente) |
| Admin · modelos (cifras oficiales del C2) | ✅ | AUC CV 0,804 ± 0,037; AUC prueba 0,731; umbral 0,150; matriz 107/103/18/72 |
| Celular (375 px) y escritorio, 40 vistas | ✅ | 0 desbordes, 0 letra < 12 px, 0 fallas de contraste, 0 campos sin nombre, 1 `h1` por página. Máximo 2 360 elementos |
| Capturas de contingencia | ✅ | 40 capturas en `contingencia/capturas/` (fuera de Git, 11 MB) |

## 3. IA generativa, exportación y generador (A11.2)

| Caso | Resultado | Evidencia |
|---|---|---|
| IA sin claves (degradación) | ✅ | «Proveedor configurado: Ninguno · modo degradado», cupo 0/50 y 0/100, sin errores |
| IA con caché y sin caché | ✅ (A12, con las claves del dueño) | «Probar conexión IA» devuelve 3 acciones sobre los KPIs reales. La segunda opinión (sin caché) responde Gemini en < 10 s, porque OpenRouter dio 429: sus modelos gratuitos estaban saturados. Pedirla otra vez sale «de caché (sin gastar cupo)». Se encontró y corrigió H-96 (probabilidad invertida) |
| Exportación Power BI | ✅ | 200, `application/zip`, **2,16 MB** con 350 clientes, ZIP válido, **sin `Content-Length`** (enviado por partes, H-89), 4,1 s |
| Generador (50 clientes) | ✅ | Corrida `624165a1` completada en **< 10 s** (2 263 ms de cómputo): 50 clientes, 69 préstamos, 4 028 cuotas, 4 743 movimientos. Muy por debajo de los 300 s |

## 4. Registros (A11.3)

| Fuente | Resultado |
|---|---|
| Supabase, API | ✅ 2 998 peticiones entre 01:00 y 01:35 UTC, **todas 2xx** (200, 201, 204, 206). Ninguna 4xx ni 5xx |
| Supabase, Postgres y Auth | ✅ 0 mensajes de error, fallo o *fatal* |
| Vercel, CLI | ⚠️ `vercel logs` devolvió 0 registros en el plan Hobby. Se puede revisar en el panel (pestaña *Logs*). La aplicación no mostró errores en ninguna prueba |
| Navegador, consola | ✅ Solo los 404 esperados. 🔧 `/favicon.ico` daba 404: se agregó `app/icon.svg` (H-92) |

## 5. Primera carga del día (A11.4)

| Medición | Tiempo |
|---|---|
| Primera página tras el despliegue (instancia fría): `/` | **8,7 s**; 5,2 s después del segundo despliegue |
| Páginas siguientes (instancia caliente) | 0,5–1 s |
| Primera visita del analista con la cartera atrasada un día | La página carga y muestra «Poniendo la cartera al día… (última fecha procesada: 30/11/2026)». La puesta al día terminó y la página se actualizó sola a «01/12/2026» unos **25 s** después del clic, sin bloquear |
| Tarea diaria | ✅ Registrada (`5 5 * * *` = 00:05 en Lima). Ejecutada a mano con `vercel crons run`: 1 s después, Supabase registra su consulta desde `GRU`. Sin el secreto, la ruta responde **401** |

Con la tarea diaria, la cartera ya estará al día a primera hora: el primer visitante solo espera el encendido de la instancia (≈ 5–9 s), no la simulación del día.

---

## 6. Hallazgos

### H-92 🔵 · El sitio no tenía ícono

**Evidencia:** en la consola, `/favicon.ico` → 404 en cada pestaña nueva. **Corrección:** `app/icon.svg` (escudo celeste del logotipo); Next.js agrega `<link rel="icon">`.

### H-93 🟡 · Cada escritura obliga a las otras instancias a releer la base completa

**Evidencia** (registros de Supabase, 01:20–01:35 UTC, pruebas intensas):
- hubo **33 lecturas completas** de la base (una consulta `HEAD` a `cuotas` por lectura) y 59 escrituras en 15 minutos;
- la app guarda toda la base en memoria. Cada escritura sube la versión global y las demás instancias vuelven a descargar todas las tablas, ≈ 18 MB sin comprimir con 350 clientes;
- el plan Free de Supabase incluye **5 GB de egreso al mes**. Al pasarlo, «you will get a notification to your billing email address and put under a grace period» (https://supabase.com/docs/guides/platform/manage-your-usage/egress).

**Estado: abierto, con mitigación.** Una demo normal está lejos del tope, pero no conviene repetir pruebas automáticas pesadas contra producción. Hay que revisar **Supabase → Usage → Egress** antes de la sustentación. La solución de fondo (versiones por tabla o lecturas parciales) cambia el diseño de la capa de datos y queda propuesta para después del examen.

### H-94 🔵 · El proyecto de Vercel quedó como «Other» y con Node 26

**Corrección:** `vercel.json` → `"framework": "nextjs"`; `package.json` → `"engines": { "node": "24.x" }`, la misma versión de las pruebas.

### H-95 🔵 · `vercel link` alteró `.gitignore` y ocultaba `.env.example`

**Corrección:** se quitó la línea `.env*` que agregó la CLI; queda `.vercel`.

### Observaciones para el dueño

- `docs/GUIA_DOCENTE.md` §7 dice «No publiques el repo ni despliegues en Vercel sin autorización del docente». El despliegue se hizo por pedido del dueño, siguiendo el plan de auditoría (A11). **Conviene confirmar con el docente** que la versión pública está autorizada; si no lo está, se puede pausar el proyecto en Vercel.
- Las direcciones de cada despliegue (`riesgoscore-huancayo-…-75220834-cloud.vercel.app`) piden iniciar sesión en Vercel (*Deployment Protection*). La dirección para compartir es **https://riesgoscore-huancayo.vercel.app**, que es pública.
- Recomendado: en Supabase → Authentication → URL Configuration, poner la **Site URL** con la dirección pública. No afecta ningún flujo, porque la app no envía correos con enlaces.

## 7. Archivos tocados en A11

- `vercel.json`, `package.json`, `.vercelignore`, `.gitignore`, `scripts/cargar-variables-vercel.ps1`;
- `app/icon.svg`;
- `README.md`, `docs/GUIA_DOCENTE.md`;
- este informe y `docs/auditoria/ESTADO.md`.

Las pruebas siguen en verde y las cifras oficiales del C2 no se tocaron.
