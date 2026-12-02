# RiesgoScore Huancayo

> **PROTOTIPO ACADÉMICO · Universidad Continental · Clientes y movimientos SIMULADOS · No es un canal oficial de Caja Huancayo.**

Sistema web «2 en 1» de evaluación de riesgo crediticio y billetera simulada, construido con **Next.js 16**, **TypeScript**, **Supabase (opcional)**, un modelo de Machine Learning exportado desde el cuaderno del C2 y una capa de IA generativa opcional. Incluye exportación de un modelo estrella para **Power BI**.

Las cifras reales se citan con su fuente; todo lo demás está rotulado como **supuesto**, **oficial UCI** o **simulado**. No se rehízo el Consolidado 2: se reutilizan su dataset, sus coeficientes y sus métricas.

**Versión publicada:** https://riesgoscore-huancayo.vercel.app (Vercel, región São Paulo, con Supabase; desplegada en la auditoría A11, 2026-12-01). En `/login` hay botones de acceso demo de un clic para los tres roles.

---

## 1. Inicio rápido

Requiere **Node 24** (`package.json` → `engines`; es la versión con la que pasan las pruebas y la que usa Vercel).

```bash
npm install
cp .env.example .env.local
# Edite .env.local: AUTH_SECRET (32+ caracteres aleatorios) y DEMO_PASSWORD (contraseña de las cuentas demo)
npm run dev
```

Abre `http://localhost:3000`. Para usar el modo local no necesitas configurar Supabase: basta con dejar las tres variables de Supabase vacías.

### Cuentas demo

| Rol | Correo | Contraseña |
|---|---|---|
| Cliente | `cliente@demo.local` | La que definas en `DEMO_PASSWORD` |
| Analista | `analista@demo.local` | La que definas en `DEMO_PASSWORD` |
| Admin | `admin@demo.local` | La que definas en `DEMO_PASSWORD` |

Si no hay cartera generada, entra como admin y usa **Generar cartera** y luego **Poner al día** desde `/admin`.

---

## 2. Scripts

| Comando | Descripción |
|---|---|
| `npm run dev` | Servidor de desarrollo |
| `npm run build` / `npm start` | Build de producción y servidor |
| `npm test` | 27 archivos / 165 pruebas con Vitest (auditoría A10). Las de integración con Supabase y las mediciones se activan aparte: ver `docs/auditoria/ESTADO.md` |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint |
| `npm run ml:export` | Regenera artefactos desde `01_Datos/SouthGermanCredit.asc` (Python 3.13 + scikit-learn 1.9.1) |

---

## 3. Qué incluye

- **Portada** con cifras verificadas y su origen, y un banner permanente de prototipo.
- **Rol cliente:** billetera con cajero simulado, solicitud de crédito con banda y factores explicativos, cuotas, notificaciones y perfil UCI.
- **Rol analista:** solicitudes a decidir, cartera filtrable, recordatorios y ficha de cliente.
- **Rol administrador:** estado del sistema, generación determinista de cartera, puesta al día, modelo, IA opcional y exportación.
- **Modelo oficial:** regresión logística del C2 (`AUC CV 0,804 ± 0,037`, `AUC prueba 0,731`, umbral `0,15`), K-Means `k = 3` y comparación de algoritmos. El reentrenamiento local nunca sobrescribe los artefactos oficiales.
- **IA híbrida:** opiniones convalidadas con Zod; sin claves, el sistema degrada con aviso y el ML sigue funcionando.
- **Power BI:** ZIP con 5 tablas de hechos y 8 dimensiones, validado antes de comprimir.
- **Documentación integrada** en `/docs`: fuentes, supuestos, modelos, arquitectura, KPIs, Power BI, guía docente, RLS y despliegue.

---

## 4. Estructura

```text
app/            Rutas y APIs (Next.js App Router)
components/     UI, formularios y visor Markdown
config/         parametros.json con origen de cada valor
data/           base.json local (ignorado por Git)
docs/           Documentación versionada
lib/            Adaptadores, ML, generador, IA y exportación
ml/             Notebook, script y artefactos oficiales + golden
supabase/       Migraciones 0001–0004 (solo código local)
tests/          Pruebas unitarias y de consistencia
```

---

## 5. Documentación

| Documento | Contenido |
|---|---|
| [`docs/FUENTES.md`](docs/FUENTES.md) | Cifras reales y derivadas con URL y página |
| [`docs/SUPUESTOS.md`](docs/SUPUESTOS.md) | Supuestos S-01…S-20 y cómo desactivarlos |
| [`docs/MODELOS.md`](docs/MODELOS.md) | Modelos, métricas oficiales y formato de artefactos |
| [`docs/ARQUITECTURA.md`](docs/ARQUITECTURA.md) | Componentes, flujo de datos y seguridad |
| [`docs/KPIS.md`](docs/KPIS.md) | Fórmulas, bases y metas de cada indicador |
| [`docs/POWERBI.md`](docs/POWERBI.md) | Modelo estrella e importación en Power BI |
| [`docs/GUIA_DOCENTE.md`](docs/GUIA_DOCENTE.md) | Recorrido de demostración por los tres roles |
| [`docs/RLS_PRUEBAS.md`](docs/RLS_PRUEBAS.md) | Pruebas de aislamiento en Supabase |
| [`docs/DESPLEGAMIENTO.md`](docs/DESPLEGAMIENTO.md) | GitHub, Supabase y Vercel (pasos manuales) |

También están disponibles en la aplicación, en `/docs`.

---

## 6. Estado del entregable

| Elemento | Estado |
|---|---|
| Código, pruebas, lint, typecheck y build | Verificados en auditoría A1: 59 pruebas, 0 errores |
| Supabase remoto | Proyecto `riesgoscore-huancayo` (São Paulo) con migraciones 0001–0004 **aplicadas** y probadas (auditoría A1) |
| GitHub | Repo creado en `https://github.com/JoshuaJBLX/Analisis_Predictivo_Caja_Huancayo.git`; commit `216dd6b` publicado en `main` (**push autorizado y ejecutado**) |
| Vercel | **No desplegado**; configuración documentada en `docs/DESPLEGAMIENTO.md` |
| Claves de IA | No incluidas; la IA degrada con aviso |
| Secretos | Solo en `.env.local`, ignorado por Git |

**El repositorio remoto y el push se hicieron con autorización explícita. Vercel y las migraciones de Supabase siguen sin ejecutarse.**

---

## 7. Reglas inviolables

1. El banner de prototipo y el aviso de datos simulados permanecen visibles.
2. `destino_latente` solo existe en el servidor; nunca se muestra ni se exporta.
3. Las métricas oficiales UCI no se alteran.
4. Los secretos solo viven en `.env.local`.
5. Los recursos originales (`00_PARA_SUBIR`, `01_Datos`, `02_Colab`, `03_PowerBI`, `04_Documentacion`, `_recursos`) no se modifican.
