# Pruebas de RLS · RiesgoScore Huancayo

> **Prototipo académico · Universidad Continental · No es un canal oficial de Caja Huancayo · Datos de clientes simulados.**

> ⚠️ **DESACTUALIZADO desde la auditoría A1 (2026-11-29).** Las consultas de este documento corresponden al esquema anterior (IDs numéricos, `nombre_visible`, migraciones `0002`–`0004` viejas), que se reemplazó porque no coincidía con el código (hallazgo H-01). El modelo de permisos vigente está en `supabase/migrations/0002_seguridad.sql` y `supabase/README.md`. Las pruebas automatizadas de RLS con los 3 roles se escriben en la auditoría **A5**. Las cuentas demo ya **no** se crean a mano: las crea el servidor.

Este documento explica cómo crear los tres usuarios demo y cómo comprobar que:

1. un cliente **no** lee datos de otro cliente;
2. un analista ve la cartera y escribe decisiones/recordatorios;
3. un admin ve todo;
4. `destino_latente` **no** es legible por cliente ni analista (solo por el servidor con `service_role`).

Las consultas ya fueron probadas en un Postgres local con un shim de `auth`/roles antes de escribir este archivo. **No se aplicaron a ningún proyecto Supabase remoto**: el proyecto está pausado y el trabajo es solo código local.

Aplica las migraciones en orden: `0001_esquema.sql`, `0002_semilla.sql`, `0003_sincronizar_parametros.sql` y `0004_endurecer_permisos.sql`. La `0004` sustituye el `UPDATE` de tabla completa sobre `perfiles` por un `GRANT UPDATE (nombre_visible)`: un cliente autenticado **no puede** cambiar su `rol` ni su `cliente_id` (segunda barrera además de RLS). Prueba adicional:

```sql
-- Con la sesión del cliente demo (no como postgres):
update public.perfiles set cliente_id = 2 where user_id = auth.uid();
-- Debe fallar: permission denied for table perfiles (o para la columna cliente_id).
```

---

## 0. Regla de contraseñas

**Las contraseñas las define el usuario humano y se guardan fuera del repositorio.** En este archivo solo aparecen correos demo; **nunca** se escribe una contraseña real ni un placeholder que pueda confundirse con una. Usa el panel de Supabase para crear cada usuario con la contraseña que tú elijas.

Correos sugeridos (cámbialos si quieres, pero luego ajusta las consultas):

| Rol | Correo demo |
|---|---|
| Cliente | `cliente@demo.local` |
| Analista | `analista@demo.local` |
| Admin | `admin@demo.local` |

---

## 1. Crear los 3 usuarios demo

### 1.1 En el Dashboard de Supabase

1. **Authentication → Users → Add user → Create new user**.
2. Ingresa el correo del cliente y la contraseña elegida por ti. Marca el correo como confirmado si el panel lo permite.
3. Repite para analista y admin con sus correos. En modo local usa la misma contraseña definida en `DEMO_PASSWORD`; en Supabase puedes elegir una distinta por usuario.
4. La migración `0001` crea automáticamente un registro en `public.perfiles` para cada usuario (trigger `on_auth_user_created`) con `rol = 'cliente'`.

### 1.2 Asignar los roles de analista y admin

Ejecuta esto en **SQL Editor** (se ejecuta como `postgres`, sin RLS):

```sql
update public.perfiles
   set rol = 'analista'::public.rol
 where user_id = (select id from auth.users where email = 'analista@demo.local');

update public.perfiles
   set rol = 'admin'::public.rol
 where user_id = (select id from auth.users where email = 'admin@demo.local');

select p.nombre_visible, u.email, p.rol, p.cliente_id
  from public.perfiles p
  join auth.users u on u.id = p.user_id
 order by u.email;
```

Resultado esperado: `cliente`, `analista`, `admin` (uno cada uno).

---

## 2. Datos mínimos para la prueba de aislamiento

Los insertamos como `postgres`/servidor (nunca desde el navegador). Se crean **dos clientes ficticios** y se vincula solo el primero con el usuario cliente demo.

```sql
insert into public.clientes
 (codigo, nombres, apellidos, dni_mask, fecha_nacimiento, edad, region, origen,
  estado_cuenta, historial_crediticio, proposito, ahorro, antiguedad_empleo,
  cuota_sobre_ingreso, otros_deudores, anios_residencia, patrimonio,
  otros_planes_pago, vivienda, n_creditos_banco, tipo_empleo, dependientes,
  telefono, ingreso_mensual_soles, egreso_mensual_soles, segmento)
values
 ('CLI-000001','Ana','Pérez','****4821', date '1992-05-10', 34, 'Junín','registrado',
  'Saldo ≥ 200 DM o sueldo','Sin créditos o todos pagados','Poco frecuentes','Bajo',
  '1 a 4 años','< 20 %','Ninguno','4 a 7 años','Ahorro o seguro de vida',
  'Ninguna','Alquilada','1','Empleado calificado','0 a 2','Sí',3500.00,1800.00,'S2'),
 ('CLI-000002','Carlos','Ramírez','****9002', date '1975-11-02', 51, 'Junín','registrado',
  'Sin cuenta corriente','Retrasos en el pasado','Poco frecuentes','Medio',
  '4 a 7 años','≥ 35 %','Codeudor','≥ 7 años','Inmueble',
  'Con bancos','Propia','2 a 3','Gerente/independiente/alta calificación','3 o más','Sí',5200.00,3900.00,'S1')
on conflict (codigo) do nothing;

update public.perfiles
   set cliente_id = (select id from public.clientes where codigo = 'CLI-000001')
 where user_id = (select id from auth.users where email = 'cliente@demo.local');

insert into public.billeteras (cliente_id, saldo)
select id, 1000.00 from public.clientes
on conflict (cliente_id) do nothing;
```

Datos auxiliares para probar préstamos y decisiones:

```sql
insert into public.solicitudes
 (codigo, cliente_id, producto_id, monto_soles, plazo_meses, frecuencia,
  cuota_estimada_soles, prob_riesgo_bruta, prob_calibrada, banda, segmento, estado)
select 'SOL-00000001', c.id, p.id, 5000.00, 12, 'Mensual', 480.00,
       0.120000, 0.050000, 'Bajo', c.segmento, 'pendiente'
  from public.clientes c
  cross join public.productos p
 where c.codigo = 'CLI-000002' and p.codigo = 'CONSUMO'
on conflict (codigo) do nothing;

insert into public.prestamos
 (codigo, cliente_id, producto_id, monto_soles, tea_pct, plazo_meses, frecuencia,
  n_cuotas, fecha_desembolso, score_al_otorgar, banda, segmento, destino_latente)
select 'PRE-00000001', c.id, p.id, 5000.00, 28.000, 12, 'Mensual', 12,
       date '2025-01-15', 0.120000, 'Bajo', c.segmento, 'pagador'
  from public.clientes c cross join public.productos p
 where c.codigo = 'CLI-000001' and p.codigo = 'CONSUMO'
on conflict (codigo) do nothing;

insert into public.prestamos
 (codigo, cliente_id, producto_id, monto_soles, tea_pct, plazo_meses, frecuencia,
  n_cuotas, fecha_desembolso, score_al_otorgar, banda, segmento, destino_latente)
select 'PRE-00000002', c.id, p.id, 5000.00, 28.000, 12, 'Mensual', 12,
       date '2025-01-15', 0.120000, 'Bajo', c.segmento, 'moroso'
  from public.clientes c cross join public.productos p
 where c.codigo = 'CLI-000002' and p.codigo = 'CONSUMO'
on conflict (codigo) do nothing;
```

> `destino_latente` se inserta aquí **solo como servidor**. Es un secreto de la simulación.

---

## 3. Cómo simular a cada rol en SQL Editor

El SQL Editor corre como `postgres` y **bypassea RLS**. Para probar de verdad, abre una transacción, fija el `sub` del JWT y cambia el rol a `authenticated`:

```sql
begin;
select set_config('request.jwt.claim.sub',
                  (select id::text from auth.users where email = 'cliente@demo.local'),
                  true);
set local role authenticated;

-- Tus consultas de prueba aquí

rollback;
```

`auth.uid()` lee `request.jwt.claim.sub`. Si tu proyecto usa el claim JSON nuevo, añade también:

```sql
select set_config('request.jwt.claims',
                  json_build_object('sub', (select id from auth.users where email = 'cliente@demo.local'),
                                    'role', 'authenticated')::text,
                  true);
```

---

## 4. Prueba 1 · El cliente no lee datos de otro

Ejecuta como **cliente demo** (plantilla del punto 3):

```sql
-- Debe devolver SOLO CLI-000001
select codigo from public.clientes order by codigo;

-- Debe devolver 0
select count(*) as filas
  from public.clientes
 where codigo = 'CLI-000002';

-- Debe devolver SOLO PRE-00000001
select codigo from public.prestamos order by codigo;

-- Debe devolver 1 (su billetera)
select count(*) as filas from public.billeteras;
```

Resultado esperado: `1 fila`, `0 filas`, `1 fila`, `1 fila`.

### Intento de escritura cruzada

```sql
-- Debe fallar: "new row violates row-level security policy"
insert into public.solicitudes
 (codigo, cliente_id, producto_id, monto_soles, plazo_meses, frecuencia,
  cuota_estimada_soles, prob_riesgo_bruta, prob_calibrada, banda, segmento)
values ('SOL-00000099', 2, 3, 1000.00, 6, 'Mensual', 180.00,
        0.10, 0.04, 'Bajo', 'S1');
```

---

## 5. Prueba 2 · Analista ve cartera y decide

Como **analista demo**:

```sql
-- Debe devolver 2 clientes y 2 préstamos
select count(*) as clientes from public.clientes;
select count(*) as prestamos from public.prestamos;

-- Debe aprobar correctamente
update public.solicitudes
   set estado = 'aprobada',
       fecha_decision = now(),
       analista_user_id = (select auth.uid()),
       motivo = 'Prueba RLS'
 where codigo = 'SOL-00000001';

select codigo, estado from public.solicitudes where codigo = 'SOL-00000001';
```

Como **cliente demo**, la misma actualización no afecta filas (no ve la solicitud ajena):

```sql
select count(*) as filas_afectadas
  from public.solicitudes
 where codigo = 'SOL-00000001';
-- 0
```

---

## 6. Prueba 3 · Admin ve todo

Como **admin demo**:

```sql
select count(*) as clientes from public.clientes;      -- 2
select count(*) as prestamos from public.prestamos;    -- 2
select count(*) as filas_estado from public.estado_sistema; -- 1
```

---

## 7. Prueba 4 · `destino_latente` permanece oculto

La columna **no tiene GRANT** para `authenticated`. No depende solo de RLS: aunque el usuario vea su propio préstamo, no puede seleccionar esa columna.

Como **cliente** o **analista** (debe fallar con *permission denied*):

```sql
select codigo, destino_latente from public.prestamos;
```

Sí funciona (lista explícita sin la columna secreta):

```sql
select codigo, cliente_id, estado from public.prestamos order by codigo;
```

Como **service_role** (solo servidor, nunca en el navegador) debe devolver los dos valores:

```sql
begin;
set local role service_role;
select codigo, destino_latente from public.prestamos order by codigo;
rollback;
```

> Nota para la app: en consultas de cliente/analista, **no usar `select *` sobre `public.prestamos`**: al expandir todas las columnas se solicita `destino_latente` y Postgres niega el permiso. Enumerar columnas o construir una vista segura en el servidor.

---

## 8. Auditoría de policies

```sql
select tablename, policyname, cmd, roles, qual, with_check
  from pg_policies
 where schemaname = 'public'
 order by tablename, policyname;

select c.relname, c.relrowsecurity as rls_activo
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
 where n.nspname = 'public' and c.relkind = 'r'
 order by c.relname;
```

Todas las tablas de negocio deben tener `rls_activo = true`.

---

## 9. Límites de esta guía

- Los datos son **ficticios** (DNI enmascarado, nombres peruanos inventados, región supuesta).
- No se incluye ninguna contraseña: se crean en el Dashboard y se guardan fuera del repo.
- Las migraciones no se aplicaron remotamente; si el proyecto sigue pausado, réanudalo primero siguiendo `supabase/README.md` y ejecuta las pruebas allí.
