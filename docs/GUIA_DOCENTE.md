# Guía docente · RiesgoScore Huancayo

> **Prototipo académico · Universidad Continental · No es un canal oficial de Caja Huancayo · Clientes y movimientos simulados.**

Recorrido sugerido de **50 a 60 minutos** para demostrar los tres roles, el modelo oficial, la IA opcional y la exportación.

**Dos formas de recorrerlo:**

- **Versión publicada (recomendada para la sustentación):** https://riesgoscore-huancayo.vercel.app. Usa Supabase y no requiere instalar nada; en `/login` los botones «Entrar como cliente / analista / admin» abren cada rol sin escribir la contraseña. Salta el paso 0.
- **En local:** sigue el paso 0; funciona sin Supabase (modo local con `data/base.json`).

> La base publicada es compartida: lo que hagas (recargas, pagos, decisiones, corridas) queda guardado. La primera visita del día puede tardar unos segundos mientras el servidor se enciende; si la cartera estaba atrasada aparece el aviso «Poniendo la cartera al día…» y los datos se actualizan solos.

---

## 0. Preparación (5 min)

```bash
npm install
cp .env.example .env.local
```

En `.env.local` define `AUTH_SECRET` y `DEMO_PASSWORD` (la contraseña de las tres cuentas demo). **No escribas la contraseña en el repositorio.** Luego:

```bash
npm run dev
```

Abre `http://localhost:3000`. Si no hay cartera generada, el portal cliente mostrará un aviso: crea una cuenta desde `/registro` o genera una cartera como admin (paso 3).

| Rol | Correo | Contraseña |
|---|---|---|
| Cliente | `cliente@demo.local` | La definida en `DEMO_PASSWORD` |
| Analista | `analista@demo.local` | La definida en `DEMO_PASSWORD` |
| Admin | `admin@demo.local` | La definida en `DEMO_PASSWORD` |

---

## 1. Portada y transparencia (5 min)

1. Muestra el **banner amarillo** permanente: «Prototipo académico · datos simulados · no es un canal oficial».
2. En `/`, señala las cifras **reales** (colocaciones 2021–2025, mora 4,44 %) con su etiqueta de fuente.
3. Abre `/fuentes`: la tabla separa **real**, **derivado**, **supuesto** y **simulado**. Pregunta al grupo qué pasaría si se presentara un supuesto como dato real.
4. Entra a `/docs` y abre `FUENTES.md`, `SUPUESTOS.md` y `MODELOS.md` en el visor integrado.

**Punto a enfatizar:** ningún número sin `origen` en `config/parametros.json` se presenta como dato de la Caja.

---

## 2. Rol cliente (12 min)

1. Cierra sesión si hace falta e ingresa con `cliente@demo.local`.
2. En `/cliente`, observa saldo, cuotas próximas/vencidas, notificaciones y última evaluación. Todo está rotulado como **simulado** salvo la banda, que viene del **modelo oficial UCI**.
3. Ve a `/cliente/billetera` y usa el **cajero simulado**: montos rápidos, teclado numérico y confirmación. Verifica en `/cliente/billetera` que el saldo y los movimientos cuadran.
4. Ve a `/cliente/solicitar`: elige producto, monto, plazo y frecuencia. El cálculo de cuota es informativo (método francés, TEA mínima real del tarifario V18).
5. Envía la solicitud. Se muestran probabilidad bruta, calibrada, banda, segmento y los factores que suben/bajan el riesgo. **La decisión final la toma el analista**, no el modelo.
6. Revisa `/cliente/cuotas`: paga una cuota desde el saldo. Comprueba que el saldo se actualiza y que el movimiento queda registrado.
7. Muestra `/cliente/notificaciones` y `/cliente/perfil` (perfil UCI de 15 atributos; sin etiqueta latente).

**Pregunta disparadora:** ¿por qué la probabilidad calibrada difiere de la bruta si el modelo no cambió? (Respuesta: corrección de prior de 30 % a 15 %, supuesto S-16; desde la auditoría A1 el π' por defecto es 0,15 para que la mora simulada quede cerca de la real.)

---

## 3. Rol analista (12 min)

1. Ingresa con `analista@demo.local`.
2. En `/analista/solicitudes`, abre la solicitud que enviaste como cliente. Revisa banda y factores, y registra una decisión (aprobar, observar o rechazar) con motivo.
3. En `/analista/cartera`, filtra por banda y estado, selecciona cuotas en riesgo y envía **recordatorios** antes del vencimiento.
4. Usa el buscador de clientes para abrir una ficha completa: perfil UCI, billetera, movimientos, préstamos, solicitudes y opiniones IA guardadas.
5. Señala que **no aparece `destino_latente`**: ni en la ficha, ni en alertas, ni en prompts. Es un secreto de la simulación.

**Punto a enfatizar:** el analista ve la cartera y escribe decisiones, pero no puede ver la etiqueta oculta ni modificar los coeficientes oficiales.

---

## 4. Rol administrador (15 min)

1. Ingresa con `admin@demo.local`.
2. En `/admin`, revisa estado del sistema, conteos por tabla, KPIs y bitácora. Pulsa **Poner al día** para proyectar la cartera hasta hoy (es idempotente: repetirlo no duplica filas).
3. En `/admin/generar`, indica cantidad (50–300), semilla y `pi_objetivo`. Pulsa **Revisar estimación** para ver filas y tamaño aproximado calculados en servidor, y luego **Confirmar generación**.
   - Cambiar la semilla reproduce otra cartera; la semilla original es `40129`.
   - Advertencia: la generación **agrega** una nueva corrida; no borra ni reemplaza los datos simulados anteriores.
4. En `/admin/modelos`, muestra:
   - métricas oficiales intactas: AUC CV `0,804 ± 0,037`, AUC prueba `0,731`, umbral `0,15`, matriz `107/103/18/72`, bandas `415/332/253`;
   - tabla comparativa de algoritmos;
   - botón de **reentrenar**: crea una versión nueva `activo = false` y **no sobrescribe** los artefactos oficiales. Si se desea, se activa desde la misma pantalla.
5. En el bloque **IA generativa** de `/admin`, muestra el proveedor configurado (solo el nombre, nunca la clave) y el botón de prueba. Si no hay claves, explica la degradación: el sistema avisa y el ML sigue funcionando.
6. En `/admin/exportar`, descarga el ZIP y abre `LEEME.txt` en el explorador de archivos.

---

## 5. Power BI y cierre (8 min)

1. Abre el ZIP descargado y muestra los 5 hechos y 8 dimensiones; destaca que `destino_latente` no está.
2. Sigue `docs/POWERBI.md` para importar los CSV y crear las relaciones. Si hay tiempo, crea una medida de mora simulada.
3. Cierra con `docs/KPIS.md`: diferencia entre mora real (4,44 %, SBS) y mora simulada (S-19, no comparable).
4. Finalmente ejecuta:

```bash
npm test        # 27 archivos, 165 pruebas (auditoría A10)
npm run typecheck
npm run lint
npm run build
```

---

## 6. Solución rápida de problemas

| Síntoma | Causa probable | Acción |
|---|---|---|
| «La cuenta demo no tiene un cliente simulado asociado» | No hay cartera generada | Admin → `/admin/generar`, luego **Poner al día** |
| No puedes iniciar sesión con las cuentas demo | `DEMO_PASSWORD` vacío o ausente | Defínelo en `.env.local` y reinicia `npm run dev` |
| El panel IA avisa que no hay proveedor | Sin `OPENROUTER_API_KEY` ni `GEMINI_API_KEY` | Es el comportamiento esperado; el ML funciona igual |
| El ZIP no aparece | Bloqueo de descargas del navegador | Revisa la carpeta de descargas o usa `POST /api/admin/exportar` |
| La mora simulada no parece la real | Definición simplificada S-19 | No es un error; ver `docs/KPIS.md` |
| Supabase no responde | Proyecto pausado | Réanudalo desde el Dashboard; mientras tanto usa el modo local |

---

## 7. Qué NO hacer en la sustentación

- No presentes la mora simulada como indicador SBS.
- No muestres ni menciones valores de `destino_latente`.
- No digas que los clientes o movimientos son reales: son generados con PRNG y semilla.
- No subas `.env.local` ni `data/base.json` a GitHub.
- No publiques el repo ni despliegues en Vercel sin autorización del docente.
