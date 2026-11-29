# 00 · Inventario inicial (A0 resumido)

Fecha: 2026-11-29

## Entorno (resumen)

- Sistema: Windows (win32). Terminal PowerShell disponible.
- Node.js y npm: según `package.json` se requiere Node 20.9+ (entorno probado con Node v25.8.1 en sesiones previas).
- Git: repositorio inicializado, remoto `origin` = `https://github.com/JoshuaJBLX/Analisis_Predictivo_Caja_Huancayo.git`, rama `main`.

## Estructura clave (presente)

- `app/`: App Router (público, `cliente/`, `analista/`, `admin/`, `api/`).
- `components/`: UI, formularios, visor Markdown.
- `config/parametros.json`: parámetros con origen.
- `data/base.json`: ignorado por Git (modo local).
- `docs/`: documentación integrada (`FUENTES`, `SUPUESTOS`, `MODELOS`, `ARQUITECTURA`, `KPIS`, `POWERBI`, `GUIA_DOCENTE`, `RLS_PRUEBAS`, `DESPLEGAMIENTO`).
- `lib/`: `ml/`, `generador/`, `llm/`, `db/`, `export/`, etc.
- `ml/artifacts/`, `ml/golden/`, scripts/notebook.
- `supabase/migrations/`: `0001_esquema.sql`, `0002_semilla.sql`, `0003_sincronizar_parametros.sql`, `0004_endurecer_permisos.sql`.
- `tests/`: 8 archivos, 34 pruebas (Vitest).

## Scripts principales (`package.json`)

- `dev`, `build`, `start`, `lint`, `typecheck`, `test`, `test:watch`, `ml:export`.

## Comparación rápida con `PLAN_MAESTRO_CONSTRUCCION.md` (alta nivel)

| Área | Estado |
|---|---|
| Estructura base y documentación | Existe / en uso |
| OLTP migraciones + RLS (código) | Existe (0001–0004); remoto Supabase no aplicado |
| Motor ML TypeScript + golden tests | Existe y probado |
| Generador + puesta al día + bloqueo por proceso | Existe y probado (smoke) |
| UI tres roles + IA opcional + export Power BI | Existe y probado (smoke/build) |
| Despliegue Vercel | No ejecutado (documentado) |

## Próximos pasos sugeridos (del `PLAN_AUDITORIA.md`)

- Ejecutar prompts A0–A12 en orden, dejando informes en `docs/auditoria/` y actualizando `ESTADO.md`.