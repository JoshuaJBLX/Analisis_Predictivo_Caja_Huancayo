# Guía manual de GitHub, Supabase y Vercel

> **Prototipo académico · Universidad Continental · No es un canal oficial de Caja Huancayo · Datos simulados.**

**Estado real del entregable:** el código está listo y verificado en local. **Ya hay un repositorio Git local con un commit inicial y el remoto configurado, pero no se creó el repositorio en GitHub, no se hizo `push`, no se aplicaron migraciones a Supabase y no se desplegó en Vercel.** `gh` no está instalado. Los pasos siguientes requieren tu autorización explícita antes de ejecutar cualquier `git push` o despliegue.

---

## 1. Preparar el repositorio local

El proyecto **ya tiene un repositorio Git local inicializado**, un commit inicial en español y el remoto `origin` configurado a `https://github.com/JoshuaJBLX/Analisis_Predictivo_Caja_Huancayo.git`. Para verificarlo desde la raíz de `Analisis_Predictivo_Caja_Huancayo`:

```bash
git status
git log --oneline
git remote -v
git check-ignore -v .env.local data/base.json
```

La revisión confirma que `.env.local`, `data/base.json`, `node_modules/` y `.next/` están excluidos. Si en el futuro aparecen secretos en `git status`, no continúes.

Si más adelante prefieres separar los cambios en commits pequeños por fase, haz `git add <archivos>` antes de cada uno. Sugerencia de mensajes:

```bash
git commit -m "Fase 1: documentar fuentes verificadas y supuestos del prototipo"
git commit -m "Fase 2: exportar artefactos del modelo UCI y golden de predicciones"
git commit -m "Fase 3: crear migraciones SQL con RLS y semilla sincronizada"
git commit -m "Fase 4: implementar motor ML, generador y puesta al dia en TypeScript"
git commit -m "Fase 5: implementar autenticacion y portales por rol"
git commit -m "Fase 6: agregar IA opcional, exportacion Power BI y documentacion final"
```

> El commit inicial ya realizado se llama «Entregar prototipo RiesgoScore Huancayo: fases 1-6 y documentación final». **No se ejecutó `git push`.**

**No ejecutar sin confirmación:**

```bash
git push -u origin main
```

---

## 2. Crear el repo en GitHub (manual)

1. Entra a `https://github.com/new` con la cuenta `JoshuaJBLX`.
2. Nombre del repositorio: `Analisis_Predictivo_Caja_Huancayo` (debe coincidir con la URL indicada).
3. Descripción sugerida: *Prototipo académico de riesgo crediticio · Universidad Continental · datos simulados*.
4. **Público o privado:** decide con el docente. El código no contiene secretos, pero contiene datos simulados y documentación de fuentes públicas.
5. **No marques** “Initialize this repository with a README”, `.gitignore` ni licencia: el repo local ya los tiene y eso evita conflictos al hacer push.
6. Crea el repositorio y verifica que la URL HTTPS sea exactamente la del paso 1.
7. Si el repo ya existiera, omite la creación y comprueba que el remoto local apunte a él.

---

## 3. Supabase (solo si se va a usar el modo remoto)

El proyecto Supabase está **pausado**. La aplicación funciona sin él; esta sección es opcional.

1. En el Dashboard de Supabase, **reanuda el proyecto** y espera a que el estado sea *Active*. Si ya no existe, créalo nuevo.
2. Copia los valores de **Project URL**, **anon key** y **service_role key**. Nunca publiques la service_role key.
3. Aplica las migraciones **en orden** (CLI recomendada):

   ```bash
   supabase login
   supabase link --project-ref <PROJECT_REF>
   supabase db push
   supabase migration list
   ```

   Alternativa sin CLI: SQL Editor → pegar `0001_esquema.sql`, ejecutar; luego `0002_semilla.sql`; luego `0003_sincronizar_parametros.sql`.

4. Verificación rápida en SQL Editor:

   ```sql
   select (select count(*) from public.productos)         as productos,
          (select count(*) from public.bandas_riesgo)     as bandas,
          (select count(*) from public.segmentos_cartera) as segmentos,
          (select count(*) from public.estado_sistema)    as filas_estado;
   -- Esperado: 4 | 3 | 3 | 1

   select sum(mezcla_pct) from public.productos;
   -- Esperado: 100.000
   ```

5. Crea los tres usuarios demo (correos y comprobaciones en `docs/RLS_PRUEBAS.md`) con la contraseña que definas tú fuera del repo.
6. Ejecuta las pruebas de aislamiento de esa guía antes de conectar la app.

**No se hicieron estos pasos en este entregable.** Las migraciones se validaron únicamente en un Postgres local temporal con un shim de `auth.uid()`.

---

## 4. Variables de entorno en Vercel

1. En Vercel → **Add New → Project** → importa el repositorio de GitHub.
2. Framework: **Next.js** (detección automática). Root directory: la raíz del repo.
3. En **Environment Variables**, agrega una por una:

| Variable | Valor | Entornos |
|---|---|---|
| `AUTH_SECRET` | Cadena aleatoria de al menos 32 caracteres | Production / Preview |
| `DEMO_PASSWORD` | Contraseña elegida para las tres cuentas demo | Production / Preview |
| `NEXT_PUBLIC_SUPABASE_URL` | Solo si usas Supabase | Production / Preview |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Solo si usas Supabase | Production / Preview |
| `SUPABASE_SERVICE_ROLE_KEY` | Solo si usas Supabase; **nunca marcar como public** | Production / Preview |
| `OPENROUTER_API_KEY`, `OPENROUTER_MODEL` | Opcional; sin clave, la IA degrada | Production / Preview |
| `GEMINI_API_KEY`, `GEMINI_MODEL`, `LLM_MODO_DOBLE` | Opcional | Production / Preview |
| `NEXT_PUBLIC_APP_URL` | `https://<dominio-de-vercel>` | Production |
| `ZONA_HORARIA` | `America/Lima` | Todos |

4. Si no configuras Supabase, **deja las tres variables vacías**: la app usará `data/base.json`. En Vercel ese modo tiene una limitación importante: el filesystem de la función es efímero y **los cambios no persisten entre invocaciones**. Para una demo pública con operaciones de escritura, configura Supabase.

5. Despliega. Espera a que el build termine y abre la URL.

---

## 5. Verificación posterior al despliegue

| Comprobación | Esperado |
|---|---|
| Banner de prototipo | Visible en todas las páginas |
| `/fuentes` y `/docs` | Cargan sin error; el visor muestra los Markdown |
| Login con `cliente@demo.local` | Entra al portal cliente |
| Login con `analista@demo.local` | Entra al portal analista |
| Login con `admin@demo.local` | Entra al panel admin |
| `/admin/exportar` | Descarga el ZIP con 13 archivos |
| Panel IA sin claves | Aviso de degradación, sin error 500 |
| Consola del navegador | Sin secretos ni `destino_latente` |

Si el build falla por `NODE_VERSION`, configura Node 20.9 o superior en **Project Settings → General → Node.js Version**.

---

## 6. Checklist de seguridad antes de publicar

- [ ] `.env.local` no está en el repo (`git check-ignore -v .env.local`).
- [ ] `data/base.json` no está en el repo.
- [ ] No hay contraseñas literales en código ni documentación.
- [ ] `SUPABASE_SERVICE_ROLE_KEY` no tiene prefijo `NEXT_PUBLIC_`.
- [ ] `destino_latente` no aparece en respuestas de API, UI ni ZIP.
- [ ] Las claves de IA están solo en variables de entorno del proveedor de hosting.
- [ ] El banner de prototipo y el aviso de datos simulados siguen visibles.

---

## 7. Estado final declarado

| Elemento | Estado |
|---|---|
| Código local y pruebas | **Listo** |
| Repositorio Git local | **Inicializado**, con un commit inicial y remoto `origin` configurado |
| Repositorio GitHub remoto | **No creado** |
| Commits y push | Commit inicial **ejecutado**; `push` **no ejecutado** |
| Migraciones en Supabase remoto | **No aplicadas** (proyecto pausado) |
| Despliegue en Vercel | **No ejecutado** |

Todo lo anterior queda pendiente de autorización humana. Esta guía existe para que puedas hacerlo sin improvisar.
