# Pruebas de seguridad por rol (RLS y rutas) · RiesgoScore Huancayo

> **Prototipo académico · Universidad Continental · No es un canal oficial de Caja Huancayo · Datos de clientes simulados.**

Desde la auditoría **A5 (2026-11-30)**, estas comprobaciones son **automáticas**. Este documento reemplaza la versión anterior, que describía un esquema que ya no existe (hallazgo H-01).

## 1. Modelo de permisos

- **Quién escribe.** Solo el **servidor** escribe en la base, con la clave secreta (`SUPABASE_SERVICE_ROLE_KEY`). Lo hace después de comprobar la sesión y el rol en cada ruta (`lib/api.ts` → `autorizar`).
- **Quién lee.** Los usuarios que inician sesión solo pueden **leer**, y solo lo que permite RLS (`supabase/migrations/0002_seguridad.sql`):

| Tabla | Cliente | Analista | Admin | Sin sesión |
|---|---|---|---|---|
| Su cliente, billetera, préstamos, cuotas, solicitudes y movimientos | ✅ solo los suyos | ✅ todos | ✅ todos | ❌ |
| `kpi_diario`, `modelos`, `estado_sistema`, `corridas_generador`, `opiniones_ia` | ❌ | ✅ | ✅ | ❌ |
| `bitacora` | ❌ | ❌ | ✅ | ❌ |
| `productos` | ✅ | ✅ | ✅ | ❌ |
| `prestamos.destino_latente` (verdad oculta del generador) | ❌ | ❌ | ❌ (solo el servidor) | ❌ |
| Escribir cualquier tabla con la clave pública | ❌ | ❌ | ❌ | ❌ |
| `control_concurrencia` y funciones `rs_*_bloqueo` | ❌ | ❌ | ❌ | ❌ |

**Rutas de la API:**
- Sin sesión → **401**.
- Con sesión pero sin el rol → **403**.
- Generar, reentrenar, activar modelos, poner al día y exportar son **solo admin**.
- Decisiones, recordatorios e IA son para **analista y admin**.
- Pagar, recargar, solicitar y el perfil son **solo cliente**, y siempre sobre **sus** datos.

## 2. Prueba automática de RLS (Supabase real)

```powershell
$env:RS_PRUEBA_SUPABASE = "1"; npx vitest run tests/rls.integracion.test.ts
```

- Entra con las 3 cuentas demo y la clave **pública**, igual que un navegador. La contraseña sale de `DEMO_PASSWORD` en `.env.local` y no se imprime.
- **Solo lee.** Las escrituras que intenta deben ser rechazadas por permisos, así que no cambia datos.
- Son 9 comprobaciones:
  1. el cliente ve solo lo suyo;
  2. no ve a otro cliente aunque pida su id;
  3. no ve tablas del personal ni `destino_latente`;
  4. no puede escribir;
  5. no puede usar las funciones de bloqueo;
  6. el analista lee toda la cartera, pero no la bitácora;
  7. el analista no escribe;
  8. el admin lee la bitácora, pero no escribe con la clave pública;
  9. sin sesión no se lee nada.
- Resultado de la auditoría A5: **9/9 en verde**.

## 3. Prueba automática de rutas por rol (servidor local)

Necesita un servidor en **modo local**, que no toca Supabase, y la carpeta `data/` vacía:

```powershell
$env:NEXT_PUBLIC_SUPABASE_URL = ""; npx next dev -p 3100
```

En otra terminal:

```powershell
$env:RS_URL_APP = "http://localhost:3100"; npx vitest run tests/auditoria/rutas_roles.test.ts
```

Llama a las rutas **directo por HTTP**, sin pasar por las pantallas, y comprueba:
- 401 sin sesión y 403 con el rol equivocado;
- que un cliente no puede pagar la cuota de otro;
- que se rechazan 12 entradas inválidas, sin mostrar detalles internos;
- los topes diarios (429).

Resultado de la auditoría A5: **6/6 en verde**. Al terminar, borra `data/base.json`.

## 4. Topes diarios (protección contra abuso)

Las cuentas demo se usan con un clic, así que las acciones costosas tienen un tope diario (`lib/limites.ts`). Se cuentan en la bitácora con la fecha de Lima:

| Acción | Por usuario y día | Toda la demo por día |
|---|---:|---:|
| Generar cartera | 5 | 10 |
| Reentrenar modelo | 10 | 20 |
| Consultas a la IA (chat, opinión y resumen) | 40 | 150 |
| Recargas de billetera | 20 | 500 |
| Solicitudes de crédito | 10 | 200 |
| Envíos de recordatorios | 30 | 100 |
| Registros de cuentas nuevas | — | 50 |

Al pasar el tope, la ruta responde **429** con un mensaje en español.
