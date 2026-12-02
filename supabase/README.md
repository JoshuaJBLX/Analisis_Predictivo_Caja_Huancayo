# Supabase · RiesgoScore Huancayo

> **Prototipo académico · Universidad Continental · No es un canal oficial de Caja Huancayo · Datos de clientes simulados.**

## Estado (auditoría A1, 2026-11-29)

- Proyecto `riesgoscore-huancayo`, región São Paulo (`sa-east-1`), plan Free.
- Migraciones `0001`–`0004` **aplicadas** y verificadas con `tests/supabase.integracion.test.ts` (cartera de 50 clientes guardada y releída por una segunda instancia, escrituras simultáneas sin pérdidas).
- Las migraciones antiguas (`0001` con IDs numéricos, `0002_semilla`, `0003_sincronizar_parametros`, `0004_endurecer_permisos`) se **reemplazaron**: no coincidían con el código (hallazgo H-01, ver `docs/auditoria/01_calidad.md`). Siguen en el historial de Git.

No guardes aquí claves ni contraseñas. Variables (en `.env.local` y en Vercel):

| Variable | Valor | Quién la ve |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `https://<ref>.supabase.co` | Pública |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Publishable key `sb_publishable_…` | Pública |
| `SUPABASE_SERVICE_ROLE_KEY` | Secret key `sb_secret_…` | **Solo servidor** |

## Archivos

| Archivo | Contenido |
|---|---|
| `migrations/0001_esquema.sql` | 16 tablas, **espejo columna por columna de `lib/types.ts`** (IDs `text`, fechas `date`, marcas `timestamptz`, dinero `numeric`), claves foráneas, CHECK e índices. `orden_fila` conserva el orden de inserción. |
| `migrations/0002_seguridad.sql` | RLS en todas las tablas. Con sesión (`authenticated`) solo se **lee**: el cliente lo suyo, analista y admin la cartera. `destino_latente` sin permiso de lectura. `anon` sin permisos. |
| `migrations/0003_concurrencia.sql` | Tabla `control_concurrencia` y funciones `rs_tomar_bloqueo` / `rs_liberar_bloqueo`: bloqueo y número de versión compartidos por todas las instancias del servidor. |
| `migrations/0004_version_kpi.sql` | Columna `estado_sistema.version_kpi`: si los KPI se calcularon con una fórmula anterior, la puesta al día recalcula el histórico (hallazgo H-21). |

## Cómo funciona la app con Supabase

1. **Lectura:** el servidor lee todas las tablas con la clave secreta, en páginas de 1 000 filas (la API no devuelve más por consulta), y guarda una copia en memoria.
2. **Escritura:** toma el bloqueo → relee si la versión cambió → aplica el cambio → guarda **solo las filas nuevas o modificadas**, en orden de dependencias → suelta el bloqueo y sube la versión.
3. Las otras instancias ven la versión nueva (se consulta cada 1,5 s como máximo) y releen.
4. **Usuarios:** las cuentas demo y los clientes que se registran se crean con la API de administración de Auth, con el correo ya confirmado (el plan gratis limita los correos por hora). El servidor crea su perfil, cliente y billetera.

## Reiniciar y generar la cartera

1. **Borrar la cartera** (definitivo): SQL Editor → pegar `scripts/reiniciar_cartera.sql` → **Run** → confirmar. Conserva las cuentas demo, los productos y el modelo oficial.
2. **Generar la cartera nueva:** desde la app (Admin → Generar cartera) o con:

   ```powershell
   $env:RS_GENERAR_SUPABASE = "1"; $env:RS_N_CLIENTES = "300"; npx vitest run tests/auditoria/generar_cartera_supabase.test.ts
   ```

   Ese script solo genera si la base no tiene clientes.

## Aplicar en un proyecto nuevo

SQL Editor → **New query** → pegar `0001_esquema.sql` → **Run**; repetir con `0002_seguridad.sql`, `0003_concurrencia.sql` y `0004_version_kpi.sql`. Luego configurar las 3 variables y entrar a la app: el servidor crea el catálogo, el estado del sistema, el modelo oficial y las cuentas demo.
