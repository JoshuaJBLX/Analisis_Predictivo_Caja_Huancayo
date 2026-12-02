# Guía manual de GitHub, Supabase y Vercel

> **Prototipo académico · Universidad Continental · No es un canal oficial de Caja Huancayo · Datos simulados.**

**Estado real del entregable** (auditoría A10, 2026-12-01):

| Parte | Estado |
|---|---|
| Repositorio en GitHub | Existe y es público. La auditoría A0–A10 está en PR encadenadas (`auditoria-a1` … `auditoria-a10`) para fusionar a `main` |
| Supabase | Proyecto `riesgoscore-huancayo` (São Paulo, plan Free) con las migraciones `0001`–`0004` aplicadas y RLS activo en las 17 tablas |
| Vercel | **Todavía no desplegado.** Se hace en la auditoría A11, siguiendo la sección 4 |

Cada paso que publica algo (push, despliegue, cambios en Supabase) requiere autorización del dueño.

---

## 1. Preparar el repositorio local

El proyecto tiene `origin` apuntando a `https://github.com/JoshuaJBLX/Analisis_Predictivo_Caja_Huancayo.git`. Para verificarlo desde la raíz del proyecto:

```bash
git status
git log --oneline
git remote -v
git check-ignore -v .env.local data/base.json contingencia/
```

`.env.local`, `data/base.json`, `contingencia/`, `node_modules/` y `.next/` están excluidos. Si en algún momento aparecen secretos en `git status`, no continúes.

---

## 2. Repositorio en GitHub

El repositorio `JoshuaJBLX/Analisis_Predictivo_Caja_Huancayo` ya existe y es público. Vercel despliega la rama `main`. Antes de A11, fusiona en orden las PR de la auditoría (#1 → #10); cada una sale de la anterior.

---

## 3. Supabase (base de datos de producción)

En Vercel **es obligatorio** usar Supabase: el modo local guarda en un archivo y el disco de Vercel es de solo lectura (hallazgo H-02).

1. **Claves** (Dashboard → **Project Settings → API Keys**, pestaña *Publishable and secret API keys*):
   - `NEXT_PUBLIC_SUPABASE_URL` = `https://<ref>.supabase.co`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` = la **Publishable key** (`sb_publishable_…`). Es pública por diseño.
   - `SUPABASE_SERVICE_ROLE_KEY` = la **Secret key** (`sb_secret_…`). **Nunca** con prefijo `NEXT_PUBLIC_` ni en el chat.
   - Se usan las claves nuevas porque las `anon`/`service_role` antiguas dejan de funcionar a fines de 2026.
2. **Migraciones**, en orden. En el proyecto actual ya están aplicadas; para un proyecto nuevo, abre SQL Editor, pega cada archivo y pulsa **Run**:
   1. `supabase/migrations/0001_esquema.sql` (tablas, espejo de `lib/types.ts`)
   2. `supabase/migrations/0002_seguridad.sql` (RLS y permisos)
   3. `supabase/migrations/0003_concurrencia.sql` (bloqueo entre instancias)
   4. `supabase/migrations/0004_version_kpi.sql` (versión de la fórmula de KPI)
3. **Usuarios demo:** no hay que crearlos a mano. Al primer arranque, el servidor crea en Supabase Auth las 3 cuentas demo (`cliente@`, `analista@`, `admin@demo.local`) con la contraseña de `DEMO_PASSWORD`. Ya existen en el proyecto actual.
4. **Auth: Site URL y redirecciones.** La app no envía correos con enlaces ni usa inicio de sesión con Google u otros:
   - las cuentas se crean ya confirmadas (`email_confirm: true`);
   - el ingreso es con contraseña.

   Por eso la Site URL no afecta a ningún flujo. Igual conviene poner la URL de Vercel en **Authentication → URL Configuration → Site URL** después de A11, para que no quede `http://localhost:3000`.
5. **Avisos del asesor de seguridad de Supabase** (revisados en A10, aceptados):
   - *RLS Enabled No Policy* en `control_concurrencia`: es intencional. Solo el servidor (clave secreta) usa esa tabla, y sin políticas nadie más puede leerla ni escribirla.
   - *Leaked Password Protection Disabled*: según Supabase, esa protección «is available on the Pro Plan and above». El plan Free no la tiene. La app exige contraseñas de al menos 8 caracteres.
6. **Verificación rápida** en SQL Editor:

   ```sql
   select (select count(*) from public.productos)      as productos,     -- 4
          (select count(*) from public.estado_sistema) as filas_estado,  -- 1
          (select count(*) from public.perfiles)       as perfiles,      -- 3 o más
          (select version from public.control_concurrencia) as version_datos;
   ```

---

## 4. Vercel

### 4.1 Crear el proyecto

1. En Vercel → **Add New → Project** → importa el repositorio de GitHub.
2. Framework: **Next.js** (detección automática). Root directory: la raíz del repo. Rama de producción: `main`.
3. **No cambies la región a mano.** El archivo `vercel.json` del repositorio ya pide `"regions": ["gru1"]`, es decir, São Paulo (AWS `sa-east-1`), la misma región que Supabase. Sin eso, Vercel usaría Washington (`iad1`) y cada consulta cruzaría el continente (hallazgo H-26). El plan Hobby permite una sola región.
4. **Fluid compute** debe quedar **activado**, que es lo normal en proyectos nuevos (Settings → Functions). Así el límite por función es de 300 s, el máximo del plan Hobby.

### 4.2 Variables de entorno

Agrega una por una en **Settings → Environment Variables**:

| Variable | Valor | Entornos |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | URL del proyecto Supabase | Production / Preview |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Publishable key (`sb_publishable_…`) | Production / Preview |
| `SUPABASE_SERVICE_ROLE_KEY` | Secret key (`sb_secret_…`). **Nunca** con prefijo público. El servidor no degrada a la clave pública | Production / Preview |
| `DEMO_PASSWORD` | Contraseña de las tres cuentas demo (la misma de tu `.env.local`) | Production / Preview |
| `CRON_SECRET` | **Nueva en A10.** 32 caracteres aleatorios (`openssl rand -hex 32`). Protege la tarea diaria (sección 4.4) | Production |
| `NEXT_PUBLIC_APP_URL` | `https://<tu-proyecto>.vercel.app`. Solo se usa como referencia al llamar a OpenRouter | Production |
| `OPENROUTER_API_KEY`, `OPENROUTER_MODEL` | Opcional; sin clave, la IA degrada y la app sigue funcionando. La clave se carga con `scripts/configurar-claves-ia.ps1` (ver abajo) | Production / Preview |
| `GEMINI_API_KEY`, `GEMINI_MODEL`, `LLM_MODO_DOBLE` | Opcional | Production / Preview |
| `OPENROUTER_LIMITE_DIARIO`, `GEMINI_LIMITE_DIARIO` | Opcional (50 y 100 por defecto). Ver `docs/MODELOS.md` §8 | Production / Preview |
| `AUTH_SECRET` | **Solo para el modo local.** Con Supabase, Supabase Auth firma las sesiones; puede quedar definida sin problema | — |

No hace falta `ZONA_HORARIA`. La zona `America/Lima` está en `config/parametros.json` y todo el código calcula «hoy» con ella, aunque Vercel corra en UTC (comprobado en A10).

**Claves de IA (auditoría A12).** `scripts/configurar-claves-ia.ps1` pide la clave de OpenRouter (`sk-or-…`) y la de Google AI Studio (`AIza…`) sin mostrarlas, comprueba con cada proveedor que funcionan, las guarda en `.env.local` y las sube a Vercel como *Sensitive*. Después hay que volver a publicar (`vercel deploy --prod`) para que la página las use.

```powershell
powershell -ExecutionPolicy Bypass -File ".\scripts\configurar-claves-ia.ps1"
```

Solo tres variables llevan prefijo `NEXT_PUBLIC_` y ninguna es secreta. Lo comprueba `tests/despliegue.test.ts`.

### 4.3 Desplegar

Pulsa **Deploy**, espera a que termine el build y abre la URL. Luego sigue la sección 5.

### 4.4 Tarea diaria (cron)

`vercel.json` programa `GET /api/sistema/cron` todos los días a las **05:05 UTC = 00:05 de Lima**. En el plan Hobby, Vercel puede ejecutarla hasta 59 min después. La tarea:
- pone la cartera al día con el nuevo día de Lima, así el primer visitante no espera;
- de paso mantiene activo Supabase Free, que se pausa tras 7 días sin uso.

Vercel envía `Authorization: Bearer <CRON_SECRET>`:
- sin `CRON_SECRET` configurado, la ruta responde 503 y no hace nada;
- con un secreto distinto, responde 401.

Para probarla después del despliegue, ve a **Settings → Cron Jobs** y pulsa **Run** junto a `/api/sistema/cron`. En **Logs** debe verse un 200 con `{"lotes":…, "alDia":true, …}`.

### 4.5 Límites del plan Hobby y cómo los respeta la app

Fuente: documentación de Vercel, revisada en A10 (2026-12-01).

| Límite de Vercel (Hobby) | Cómo lo respeta la app |
|---|---|
| Duración máxima por función: 300 s (Fluid compute) | Las rutas pesadas declaran `maxDuration = 300`: generar, reentrenar, exportar, puesta al día y cron. El bloqueo de la base dura 280 s, así que se libera antes. La puesta al día al entrar usa 45 s y la del cron 240 s, en lotes de hasta 60 días |
| `after()` comparte el mismo tope | La puesta al día que corre después de enviar la página tiene un presupuesto de 45 s y continúa en la siguiente visita o en el cron |
| Respuesta máxima de 4,5 MB (salvo respuestas por partes) | El ZIP de Power BI se envía por partes. Hoy pesa 1,84 MB con 300 clientes, ≈ 6 KB por cliente |
| Una sola región | `gru1`, junto a Supabase |
| Cron: una vez al día, con precisión de ±59 min | Un solo cron diario a las 00:05 de Lima |
| Memoria: 2 GB | La base completa pesa ≈ 25 MB en JSON con 500 clientes (medido en A9); cabe con holgura |

El generador crea como máximo 300 clientes por corrida. En A11 se mide en producción una corrida de 50 clientes.

---

## 5. Verificación posterior al despliegue

La verificación completa está en la auditoría A11 (`docs/GUIA_DOCENTE.md` con los 3 roles).

| Comprobación | Esperado |
|---|---|
| Banner de prototipo | Visible en todas las páginas |
| `/fuentes` y `/docs` | Cargan sin error; el visor muestra los Markdown |
| Acceso demo con los 3 roles | Entra al portal de cada rol |
| `/admin/exportar` | Descarga el ZIP con 13 archivos |
| Panel IA sin claves | Aviso de degradación, sin error 500 |
| Settings → Functions | Región `gru1` y Fluid compute activo |
| Settings → Cron Jobs → Run | 200 en los logs |
| Consola del navegador | Sin secretos ni `destino_latente` |

Si el build falla por `NODE_VERSION`, configura Node 20.9 o superior en **Project Settings → General → Node.js Version**.

---

## 6. Plan de contingencia para la sustentación

1. **ZIP de Power BI reciente.** Con el Supabase real y en solo lectura:

   ```powershell
   $env:RS_PRUEBA_SUPABASE = "1"; npx vitest run tests/auditoria/contingencia.test.ts
   ```

   El archivo queda en la carpeta `contingencia/`, que Git ignora. Cópialo a una USB o a Drive junto con el `.pbix` del C2.
2. **Capturas de cada pantalla** con los 3 roles, desde la URL pública (A11). Guárdalas en `contingencia/capturas/`.
3. **Video corto** (opcional, 2–3 min) recorriendo los 3 roles.
4. **Opiniones de IA precalculadas** (modo demo, `docs/MODELOS.md` §8). Requieren una clave de OpenRouter o Gemini:

   ```powershell
   $env:RS_PRECALCULAR_OPINIONES = "1"; npx vitest run tests/auditoria/precalcular_opiniones.test.ts
   ```

   Sin claves, el panel de IA muestra el aviso de degradación y el modelo logístico sigue funcionando.
5. **El día anterior:**
   - entra al sistema con los 3 roles;
   - mira en Vercel → Cron Jobs que la tarea corrió esa madrugada;
   - en Supabase, verifica que el proyecto **no** está pausado. Si lo está, pulsa **Restore project** y espera unos minutos.

---

## 7. Checklist de seguridad antes de publicar

- [ ] `.env.local` no está en el repo (`git check-ignore -v .env.local`).
- [ ] `data/base.json` y `contingencia/` no están en el repo.
- [ ] No hay contraseñas literales en el código ni en la documentación.
- [ ] `SUPABASE_SERVICE_ROLE_KEY` y `CRON_SECRET` no tienen prefijo `NEXT_PUBLIC_`.
- [ ] `destino_latente` no aparece en respuestas de API, UI ni ZIP.
- [ ] Las claves de IA están solo en las variables de entorno de Vercel.
- [ ] El banner de prototipo y el aviso de datos simulados siguen visibles.
