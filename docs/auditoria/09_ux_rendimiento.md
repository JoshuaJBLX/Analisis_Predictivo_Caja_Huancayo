# 09 · Experiencia de uso, accesibilidad y rendimiento (Prompt A9)

- **Fecha:** 2026-12-01 (America/Lima).
- **Rama:** `auditoria-a9`, que sale de `auditoria-a8`.
- **Cómo se auditó:**
  - Una **copia local** de la app (modo local, `data/base.json`, sin tocar Supabase) con **500 clientes**: dos corridas del generador de 300 y 200 clientes, semillas 40129 y 40130.
  - Un **recorrido automático** con Playwright de las 18 pantallas en celular (375 px) y escritorio (1 280 px). En cada vista mide:
    - desborde horizontal;
    - letra menor de 12 px;
    - contraste WCAG de cada texto contra su fondo real (con transparencias);
    - campos y botones sin nombre accesible;
    - número de `h1`;
    - tamaño del DOM.
  - **Tiempos y peso** de cada página con `curl`, antes y después, en modo desarrollo. Al final también con la versión de producción (`next build` + `next start`).
  - **Supabase real en solo lectura:** índices de las tablas (`pg_indexes`) y una carga en frío medida desde Lima.
  - **Pruebas manuales** en el navegador: filtros, páginas, ficha, aviso de puesta al día y mensajes de error.
- **Leyenda:** ✅ cumple · 🔧 corregido en A9 (con prueba).

---

## 1. Resultado por punto del prompt

| Punto | Resultado |
|---|---|
| 1. Cada pantalla en escritorio y en celular (375 px) | 🔧 **4 pantallas se desbordaban** a 375 px (H-78). Ahora **0 desbordes en 40 vistas** (18 pantallas y la página 404, a los dos anchos) |
| 1. Textos legibles (tamaño grande) | 🔧 Los encabezados de **todas** las tablas medían 11,5 px; las fuentes del inicio y los ejes del gráfico, 11 px (H-80). Ahora el mínimo es 12 px |
| 1. Contraste suficiente | 🔧 El coral sobre fondos teñidos daba 3,9–4,3:1. Los ejes del gráfico daban 3,1:1 y un texto rojo 2,5:1 (H-79). Ahora todo pasa **4,5:1 (WCAG AA)** |
| 1. Botones con estado de carga | ✅ 16 de 17 componentes ya lo tenían. 🔧 Los botones Aprobar, Observar, Rechazar y Segunda opinión no decían qué pasaba; ahora muestran «Registrando la decisión…» (H-81) |
| 1. Mensajes de error en español claro | 🔧 **H-18**: la validación respondía en inglés y la pantalla solo decía «Datos inválidos». Ahora: «Revisa los datos: El monto debe ser como mínimo 50.» Además la 404 y el error del servidor estaban en inglés (H-81) |
| 1. Estados vacíos con instrucción | ✅ Todos los vacíos dicen qué hacer. 🔧 Los vacíos por filtro ahora indican cómo salir («Cambia la búsqueda o elige «Todas»») |
| 2. Estilo C2 (colores del plan, bandas con color + texto) | ✅ Paleta del plan §6 en variables CSS y bandas con color + texto (`Bajo`/`Medio`/`Alto`). 🔧 El gráfico de mora usaba grises, ámbar y azul por defecto (H-85) |
| 3. Rendimiento con ≥ 500 clientes | 🔧 **«Cartera y cobranza» pesaba 7,07 MB y tardaba 5,1 s; «Solicitudes», 5,8 MB y 2,2 s** (H-76, H-77). Ahora: 0,24 MB y 68 ms, y 0,19 MB y 50 ms (producción) |
| 3. Paginación en tablas grandes | 🔧 La cartera (3 378 cuotas), las alertas (821), las solicitudes (714) y la lista de clientes (500) se mandaban completas. Ahora se paginan **en el servidor**: 50, 25, 20 y 60 |
| 3. Índices para las consultas lentas | ✅ Las 17 tablas tienen índice en `orden_fila`, la columna por la que se leen, y Postgres lo usa (`idx_scan` alto, `seq_scan` bajo). 🔧 Se evitó descargar la base varias veces en paralelo (H-86) |
| 4. «Poner al día» no congela la UI | ✅ Ya corría después de enviar la página (`after()`). 🔧 Pero no avisaba nada y la pantalla mostraba en silencio los datos del día anterior (H-82). Ahora hay un aviso con progreso y los datos se recargan solos al terminar |

---

## 2. Mediciones

### 2.1 Antes y después (500 clientes, modo desarrollo, la misma máquina)

| Página | Antes | Después |
|---|---:|---:|
| `/analista/cartera` | 5,08 s · 7 072 KB · 58 664 nodos | 0,54 s · 255 KB · ≤ 2 357 nodos |
| `/analista/solicitudes` | 2,20 s · 5 834 KB · 48 265 nodos | 0,42 s · 189 KB |
| `/analista` (panel) | 0,30 s · 81 KB | sin cambio relevante |
| `/cliente/cuotas` | 1,12 s · 272 KB | sin cambio relevante |

El modo desarrollo agrega datos de depuración, por eso se compara desarrollo contra desarrollo.

### 2.2 Versión de producción (500 clientes, `next build` + `next start`, promedio de 3)

| Página | Tiempo de servidor | Peso | Comprimido (gzip) |
|---|---:|---:|---:|
| `/analista` | 30 ms | 70 KB | — |
| `/analista/solicitudes` | 50 ms | 186 KB | 16 KB |
| `/analista/cartera` | 68 ms | 244 KB | 29 KB |
| `/cliente` | 21 ms | 60 KB | — |
| `/cliente/cuotas` | 40 ms | 236 KB | 17 KB |
| `/cliente/billetera` | 27 ms | 99 KB | — |
| `/admin` | 27 ms | 74 KB | — |

### 2.3 Armado de pantallas y carga de la base (`tests/auditoria/rendimiento.test.ts`, solo lectura)

| Medición | Supabase real (300 clientes) | Copia local (500 clientes) |
|---|---:|---:|
| Carga en frío de la base (3 lecturas simultáneas) | **4 964 ms** desde Lima | 385 ms (archivo) |
| KPIs del panel del analista | 5 ms | 8 ms |
| Alertas de cobranza | 11 ms (556 alertas) | 21 ms (821 alertas) |
| Cartera y cobranza (página + lista + ficha) | 28 ms → envía ≈ 26 KB | 34 ms → envía ≈ 26 KB |
| Solicitudes (una página) | 2 ms → envía ≈ 22 KB | 2 ms → envía ≈ 22 KB |

**Lectura:** una vez cargada la base, cada pantalla se arma en milisegundos. El costo que queda es la **primera** carga de una instancia del servidor: unos 5 s desde Lima, porque Supabase está en São Paulo. Es el hallazgo **H-26**: en A10 la función de Vercel se ubica en la región `gru1` (São Paulo), junto a la base.

---

## 3. Hallazgos

### H-76 🟠 · «Cartera y cobranza» mandaba toda la cartera al navegador

**Evidencia:** `app/analista/cartera/page.tsx` y los componentes `tabla-cartera.tsx`, `tabla-alertas.tsx` y `buscador-clientes.tsx` (versión de A8). Con 500 clientes, la página mandaba:
- las 3 378 cuotas en seguimiento;
- las 821 alertas (se mostraban 25);
- la **ficha completa de los 500 clientes**: perfil UCI, movimientos, préstamos y opiniones.

Además armaba cada ficha recorriendo todas las cuotas y movimientos por cada cliente (≈ 40 millones de comparaciones). Resultado: 7,07 MB, 5,1 s y 58 664 elementos en pantalla. En un celular la página quedaba inutilizable.

**Corrección** (`lib/vistas/cartera.ts`, `lib/paginacion.ts`, `components/filtros-url.tsx`):
- índices (`Map`) que se arman una sola vez;
- búsqueda, filtros y página **en la URL** (`?q=…&banda=…&estado=…&pagina=…`, `?nivel=…&pa=…`), resueltos en el servidor;
- tabla de 50 cuotas y alertas de 25;
- lista de clientes liviana (máx. 60, con buscador) y la ficha **solo del cliente elegido** (`?cliente=…`);
- la búsqueda ignora tildes («chavez» encuentra «Chávez»);
- mientras llega la nueva página, la tabla se atenúa y aparece «Actualizando…»; la pantalla no se congela;
- el botón «Seleccionar sin recordatorio (máx. 100)» sigue funcionando: el servidor envía esos ids aparte.

### H-77 🟠 · «Solicitudes» mandaba todas las tarjetas

**Evidencia:** `app/analista/solicitudes/page.tsx` (versión de A8):
- buscaba cliente y producto con `find` por cada solicitud;
- enviaba las 714 tarjetas con **todos** sus factores, aunque se muestran 3 + 3.

Resultado: 5,8 MB, 2,2 s y 48 265 elementos.

**Corrección** (`lib/vistas/solicitudes.ts`):
- 20 solicitudes por página, pendientes primero;
- filtro por estado con el conteo de cada uno («Aprobadas (714)»);
- búsqueda en el servidor;
- solo los 3 factores que suben y los 3 que bajan.

### H-78 🟡 · Desborde horizontal en el celular

**Evidencia:** a 375 px, cuatro pantallas se salían por la derecha:

| Pantalla | Desborde |
|---|---:|
| `/` | 23 px |
| `/cliente/billetera` | 215 px |
| `/analista/cartera` | 136 px |
| `/admin` | 242 px |

La causa: una tabla ancha dentro de una tarjeta, y la tarjeta dentro de una grilla. Sin `min-width: 0`, la grilla se estiraba al ancho de la tabla.

**Corrección:** `min-w-0` en `Tarjeta` (`components/ui.tsx`) y `grid-cols-1` en la grilla de la ficha. Las tablas se desplazan dentro de su tarjeta.

### H-79 🟡 · Contraste insuficiente

**Evidencia** (contraste medido contra el fondo real; WCAG AA pide 4,5:1):

| Texto | Contraste |
|---|---:|
| Etiqueta «dato simulado» | 3,93:1 |
| Bandas «Alto» y estados «vencida» | 4,21:1 |
| «Factores que suben» | 4,34:1 |
| Ejes del gráfico (`#64748b`) | 3,1:1 |
| Cupo agotado de la IA (`text-riesgo`) | 2,5:1 |

**Corrección:**
- Nuevo tono `--rs-coral-claro: #FF7A88` **solo para texto**, con 5,0–5,6:1 sobre los mismos fondos.
- El coral del plan (`#FF4D5E`) se conserva en rellenos, bordes y la línea del gráfico.

### H-80 🟡 · Letra menor de 12 px

**Evidencia:**
- `.tabla-datos th` medía 0,72 rem (11,5 px) en todas las tablas;
- las fuentes de las tarjetas del inicio usaban `text-[11px]`;
- los ejes del gráfico usaban 11 px.

**Corrección:** todo a 12 px como mínimo.

### H-81 🟡 · Sin pantallas de carga ni de error, y la 404 en inglés

**Evidencia:**
- No había ningún `loading.tsx`: al hacer clic en «Cartera y cobranza», la pantalla no cambiaba hasta 5 s.
- Un fallo del servidor mostraba la página genérica de Next.js en inglés.
- `/no-existe` respondía «404: This page could not be found.» sobre fondo blanco.

**Corrección:**
- `loading.tsx` por rol (`components/pantalla-cargando.tsx`, con `role="status"`);
- `app/error.tsx` (usa `retry()`, la API de Next.js 16);
- `app/global-error.tsx` y `app/not-found.tsx`, en español y con el estilo C2;
- texto de carga en los botones de decisión.

### H-82 🟡 · La primera visita del día mostraba datos de ayer sin avisar

**Evidencia:** los diseños de rol ejecutan la puesta al día con `after()`, sin bloquear, lo que está bien. Pero:
- la página se armaba con la fecha anterior;
- nada lo indicaba;
- al terminar, la pantalla no se actualizaba.

**Corrección:**
- `estadoPuestaAlDia()` (`lib/generador/ponerAlDia.ts`) es la **misma** condición que usa la puesta automática.
- El diseño de cada rol le pasa ese estado a `AvisoPuestaAlDia`.
- Si la página se armó con datos atrasados, el aviso dice «Poniendo la cartera al día… Puedes seguir usando la aplicación».
- Cada 3 s consulta `GET /api/sistema/puesta-al-dia` (solo fechas, requiere sesión).
- Al terminar, muestra «La cartera ya está al día» y recarga los datos (`router.refresh()`).
- Si tarda más de 2 minutos, sugiere «Poner al día» del admin.
- Probado en el navegador con la copia local atrasada 20 días.

### H-83 🔵 · Campos sin nombre accesible y casillas pequeñas

**Evidencia:**
- Los buscadores de cartera y solicitudes, y el campo del chat de IA, solo tenían `placeholder`; un lector de pantalla no los nombra.
- Las casillas de selección medían 16 px.

**Corrección:** `aria-label` en los tres campos y casillas de 20 px.

### H-84 🔵 · Títulos principales repetidos

**Evidencia:**
- Las páginas de cada rol tenían **dos** `h1`: el del diseño («Estación del analista») y el de la página.
- `/login` y `/registro` no tenían ninguno.

**Corrección:** el título del diseño pasa a párrafo, y cada página tiene un solo `h1` (visible u oculto para lectores de pantalla).

### H-85 🔵 · Gráfico fuera del estilo C2 y sin texto alternativo

**Evidencia:** `components/grafico-mora.tsx` usaba:
- grilla gris clara (`#e2e8f0`);
- tooltip blanco;
- meta en ámbar (`#f59e0b`);
- azul de Tailwind en el inicio.

Para un lector de pantalla, el gráfico era invisible.

**Corrección:**
- colores del plan: celeste, dorado para la meta, grilla y tooltip oscuros;
- `role="img"` con una descripción, por ejemplo «… de ene-25 (x %) a dic-26 (y %); meta 4,00 %».

### H-86 🟡 · Varias descargas completas de la base al mismo tiempo

**Evidencia:** `leerBase()` en `lib/db/store.ts`. Con una instancia recién encendida, cada lectura simultánea bajaba todas las tablas por su cuenta. Piden la base a la vez:
- el diseño (por el aviso de H-82);
- la página;
- la puesta al día.

Con 300 clientes, cada descarga son unos 5 s desde Lima.

**Corrección:** las lecturas simultáneas de la misma versión comparten **una** descarga. La prueba con un Supabase falso confirma que 3 lecturas hacen 1 descarga; con el código anterior, la misma prueba falla.

### H-18 🟡 · Mensajes de validación en inglés (abierto desde A1)

**Corrección** (`lib/validacion.ts`, que se carga desde `lib/api.ts`):
- zod queda configurado en español, con mensajes propios para los casos comunes;
- la respuesta trae una frase lista para mostrar, con el nombre del campo, por ejemplo:
  - «Revisa los datos: El número de clientes debe ser como mínimo 50.»
  - «La frecuencia debe ser una de estas opciones: Mensual, Quincenal, Semanal, Diaria.»
- `detalles` se conserva para depurar.

### H-26 🟡 · Latencia hacia Supabase (abierto desde A1)

**Medido en A9:** la carga en frío de la base tarda 4,96 s desde Lima con 300 clientes. **Sigue abierto para A10:** se resuelve ubicando la función de Vercel en `gru1`, junto a la base en `sa-east-1`.

---

## 4. Pruebas nuevas

- **`tests/ux-paginacion.test.ts`** (9 pruebas, cartera generada de 80 clientes):
  - lectura segura de la URL;
  - unir todas las páginas da **exactamente** la lista de antes, en el mismo orden;
  - los filtros equivalen a los del navegador;
  - la ficha es igual a la que armaba la versión anterior;
  - alertas en páginas de 25 sin perder ninguna;
  - lo enviado pesa menos de 80 KB y no incluye `destino_latente`.
- **`tests/ux-accesibilidad.test.ts`** (13 pruebas):
  - contraste WCAG de la paleta sobre los fondos reales;
  - ningún `text-coral`/`text-riesgo` como color de texto;
  - letra de 12 px como mínimo;
  - un solo `h1` por página;
  - pantallas de carga, error y 404 en español;
  - mensajes de zod en español;
  - condición de la puesta al día.
- **`tests/store-lectura-compartida.test.ts`** (3 pruebas, Supabase falso): 3 lecturas simultáneas hacen 1 descarga; la caché se respeta; una versión nueva provoca 1 sola descarga. Con el código de A8 fallan 2 de las 3.
- **`tests/auditoria/rendimiento.test.ts`** (se activa con `RS_PRUEBA_SUPABASE=1` o `RS_BASE_JSON=…`, solo lectura): las mediciones de la sección 2.3.

## 5. Verificación

- `npm test`: 26 archivos y 155 pruebas en verde (9 archivos se activan aparte).
- Lint y tipos sin errores; el build es correcto.
- Recorrido automático final: 40 vistas sin:
  - desbordes;
  - letra pequeña;
  - fallas de contraste;
  - campos sin nombre;
  - `h1` repetidos.
- Pruebas manuales en el navegador (375 px):
  - página siguiente, búsqueda sin tildes, elegir un cliente de la ficha;
  - filtro de solicitudes por estado, vacío con instrucción;
  - aviso de puesta al día de principio a fin.

## 6. Pendientes que no son de A9

- **H-26:** región `gru1` en Vercel (A10).
- **H-37:** historial de corridas y filtros de bitácora del admin (funcionalidad, no rendimiento).

## 7. Archivos tocados

- **Nuevos:**
  - `lib/paginacion.ts`, `lib/vistas/cartera.ts`, `lib/vistas/solicitudes.ts`, `lib/validacion.ts`;
  - `components/filtros-url.tsx`, `components/pantalla-cargando.tsx`, `components/aviso-puesta-al-dia.tsx`;
  - `app/error.tsx`, `app/global-error.tsx`, `app/not-found.tsx`, `app/{admin,analista,cliente}/loading.tsx`.
- **Cambiados:**
  - páginas de analista (`cartera`, `solicitudes`), diseños de los 3 roles, `login`, `registro`, `cliente`, `cliente/billetera`, inicio;
  - componentes de tablas, ficha, panel de IA y gráfico;
  - `components/ui.tsx`, `app/globals.css`, `lib/api.ts`, `lib/db/store.ts`, `lib/generador/ponerAlDia.ts`, `app/api/sistema/puesta-al-dia/route.ts`;
  - 27 clases `text-coral`/`text-riesgo` de texto pasan a `text-coral-claro`.
- **Pruebas:** las 4 de la sección 4.
- **Documentos:** este informe y `docs/auditoria/ESTADO.md`.
