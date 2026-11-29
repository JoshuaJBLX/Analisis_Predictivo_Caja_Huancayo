# Supabase · RiesgoScore Huancayo

> **Prototipo académico · Universidad Continental · No es un canal oficial de Caja Huancayo · Datos de clientes simulados.**

## Estado actual

**El proyecto Supabase está PAUSADO y las migraciones de este directorio NO se han aplicado a ningún proyecto remoto.** Este entregable es solo código local. Supabase Free pausa los proyectos tras 7 días sin actividad; para aplicar estas migraciones más adelante hay que **reanudar el proyecto desde el Dashboard** y esperar a que esté activo.

No guardes aquí la URL definitiva, las claves API ni contraseñas. En la app se usarán variables de entorno:

- `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY` (públicas, cliente).
- `SUPABASE_SERVICE_ROLE_KEY` (**solo servidor**; nunca en `NEXT_PUBLIC_*`). La necesita el generador, la puesta al día y la lectura de `destino_latente`.

---

## Archivos

| Archivo | Contenido |
|---|---|
| `migrations/0001_esquema.sql` | Enums, las 16 tablas OLTP de la sección 4.1 más 2 catálogos (bandas/segmentos), CHECK, FK con ON DELETE, índices, triggers `updated_at`, trigger de creación de `perfiles` desde `auth.users`, RLS de 3 roles y GRANT con columna `destino_latente` protegida. |
| `migrations/0002_semilla.sql` | Fila única de `estado_sistema`, 4 productos, 3 bandas, 3 segmentos y el marcador del modelo oficial UCI. |
| `../docs/RLS_PRUEBAS.md` | Cómo crear los 3 usuarios demo (contraseñas elegidas por el humano) y consultas para verificar el aislamiento. |

Orden de aplicación: **primero `0001`, después `0002`**. `0002` depende de los catálogos y del enum creados en `0001`.

---

## Opción A · CLI de Supabase (recomendado)

1. Instala/actualiza la CLI y autentícate:

   ```bash
   supabase --version
   supabase login
   ```

2. Enlaza el proyecto (necesitas el *Project Ref* del Dashboard):

   ```bash
   supabase link --project-ref <PROJECT_REF>
   ```

3. Aplica las migraciones pendientes:

   ```bash
   supabase db push
   ```

   Para verificar el estado: `supabase migration list`.

### Si quieres probar en local primero

```bash
supabase init          # solo si aún no existe config.toml
supabase start
supabase db reset      # recreate + aplica todas las migraciones + seed local
```

`supabase db reset` ejecuta también los scripts de seed local que configures en `supabase/config.toml`. Las migraciones de este directorio son suficientes para crear el esquema; los datos de prueba de usuarios están en `docs/RLS_PRUEBAS.md`.

---

## Opción B · Editor SQL del Dashboard

1. Reanuda el proyecto si está pausado.
2. Entra a **SQL Editor → New query**.
3. Pega todo el contenido de `migrations/0001_esquema.sql` y pulsa **Run**.
4. Crea otra query, pega `migrations/0002_semilla.sql` y pulsa **Run**.
5. Comprobación rápida:

   ```sql
   select (select count(*) from public.productos)       as productos,
          (select count(*) from public.bandas_riesgo)   as bandas,
          (select count(*) from public.segmentos_cartera) as segmentos,
          (select count(*) from public.estado_sistema)  as filas_estado;
   -- Esperado: 4 | 3 | 3 | 1
   ```

6. Crea los usuarios demo y ejecuta las pruebas de `docs/RLS_PRUEBAS.md`.

> Si una migración falla a mitad de camino en el editor, no la reejecutes a ciegas: revisa `pg_policies`, `pg_constraint` y `pg_trigger` para ver qué quedó aplicado. La CLI lleva el control de versiones de migraciones y es más segura para esto.

---

## Supuestos y sincronización pendiente

- `config/parametros.json` **no existía** cuando se escribió esta migración. Los plazos, montos, TEA y frecuencias de `productos` están marcados como **SUPUESTO del grupo** (`es_supuesto = true`).
- El ticket de referencia `S/ 14 124` es **derivado de fuente real** (Memoria Anual 2025: S/ 9 393 MM ÷ 665 064 deudores).
- Bandas y segmentos vienen del análisis UCI del Consolidado 2 (dataset South German Credit), **no** de cartera real de la Caja.
- Las métricas del modelo oficial son las del C2; los coeficientes se dejan vacíos y se importarán desde `ml/artifacts/logistica.json`. No se inventan.
- Cuando se cree `config/parametros.json`, sincronizar los valores con una **nueva migración `0003`** (no editar `0001`/`0002` ya aplicadas) y documentar cada valor en `docs/SUPUESTOS.md`.

---

## Validación realizada

Las dos migraciones se ejecutaron en un **Postgres local temporal** con un shim mínimo de `auth.users`, `auth.uid()` y los roles `anon`/`authenticated`/`service_role`. Se verificó:

- creación de esquema y semilla sin errores;
- trigger de `perfiles` al insertar en `auth.users`;
- cliente ve solo `CLI-000001` y solo `PRE-00000001`;
- analista ve los 2 préstamos y puede aprobar una solicitud;
- admin ve todo;
- `select destino_latente ...` falla para cliente y analista, y funciona con `service_role`;
- insert de solicitud para otro `cliente_id` falla por RLS.

La base temporal fue eliminada. **Ningún proyecto remoto fue modificado.**
