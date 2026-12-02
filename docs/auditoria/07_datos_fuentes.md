# 07 · Honestidad de datos y fuentes (Prompt A7)

- **Fecha:** 2026-11-30 (America/Lima).
- **Rama:** `auditoria-a7`, que sale de `auditoria-a6`.
- **Cómo se auditó:**
  - Búsqueda de cifras en la interfaz (`app/`, `components/`) y en los documentos (`README.md`, `docs/`).
  - Script que recorre **todos** los valores de `config/parametros.json`.
  - Lectura de la página «Real vs simulado» en el navegador.
  - Verificación de una fuente pendiente en el PDF oficial de la SBS.
- **Leyenda:** ✅ cumple · 🔧 corregido en A7 (con prueba).

---

## 1. Resultado por punto del prompt

| Punto | Resultado |
|---|---|
| 1. Toda cifra presentada como real tiene URL y página en `FUENTES.md` | ✅ No hay ninguna cifra real sin fuente: 🔴 0. La interfaz no tiene cifras reales escritas a mano: toma las de `parametros.json`, cada una con su fuente, y la portada muestra la fuente en cada tarjeta. En los documentos solo aparecen 4,44 % (PCR), S/ 14 124 (derivado), los 1 000 créditos UCI y las métricas UCI, todos con fuente. 🔧 La serie de las 11 CMAC no nombraba su fuente pública |
| 2. `parametros.json` con «origen» en cada valor y supuestos explicados | 🔧 **83 valores** (después de A7): 1 no tenía origen (`calibration.formula_origen`). Los supuestos pedidos están en `SUPUESTOS.md`: frecuencias semanal/diaria (S-10), percentil DM → S/ (S-13), π' (S-16), recordatorio (S-18), mora simplificada vs SBS (S-19) y «Negocio → Poco frecuentes» (S-25). 🔧 S-21 (120 días) no tenía su fuente verificada |
| 3. Banner en todas las pantallas, sin logo oficial ni imitación del login de la Caja | ✅ El banner va en `app/layout.tsx`, en todas las rutas (incluida la 404, verificado en A2). No hay carpeta `public/` ni imágenes. La marca es propia («RiesgoScore Huancayo») |
| 4. Página «Fuentes y supuestos» completa y comprensible | 🔧 Tenía un contador engañoso, valores en «—», una errata y no listaba los supuestos (H-67) |
| 5. Metas del grupo rotuladas | ✅ «≤ 4,0 % · propuesta del grupo» en la portada, el panel del analista, la tabla de 9 KPI, el gráfico y la configuración (`es_meta_oficial_de_la_caja: false`) |

---

## 2. Hallazgos

### H-27 🔵 · Límites de recarga fijos en el código (abierto desde A1)

**Evidencia.** `z.number().min(50).max(5000)` en `app/api/cliente/recarga/route.ts`, más los textos «S/ 50 a S/ 5 000» del formulario y de la portada del cliente, sin origen declarado.

**Corrección.**
- Nuevos `simulacion.recarga_min_soles` (50) y `recarga_max_soles` (5 000), con origen «supuesto» (S-12).
- La ruta, el formulario y la portada los leen de la configuración.
- El mensaje de error ahora está en español: «La recarga mínima es S/ 50». Se verificó por HTTP con la cuenta demo cliente.

### H-68 🟡 · La fuente de los 120 días de castigo (S-21) no estaba verificada

**Evidencia.** `SUPUESTOS.md` (S-21) y `parametros.json` decían «la fuente exacta se verifica en la auditoría A7».

**Verificación.** Se leyó el texto del PDF oficial del [Glosario SBS SF-0002 (enero 2025)](https://intranet2.sbs.gob.pe/estadistica/financiera/2025/Enero/SF-0002-en2025.PDF). Para créditos a pequeñas empresas, microempresas y de consumo:
- Normal: atraso «de hasta 8 días».
- CPP: «entre 9 y 30 días».
- Deficiente: «entre 31 y 60 días».
- Dudoso: «de 61 a 120 días».
- Pérdida: «atraso en el pago **mayor a 120 días calendario**».

**Corrección.**
- Nueva fila 35 (real) en `FUENTES.md`.
- Nueva cifra real `clasificacion_deudor_sbs_dias` en `parametros.json`, que la página «Real vs simulado» ya muestra.
- S-21 cita la fuente y declara la simplificación: en la SBS, pasar a Pérdida obliga a provisionar, pero el castigo contable es una decisión posterior de la entidad.

El enlace antiguo al Reglamento 11356-2008 en la intranet de la SBS da **404**, y el BCRP bloquea la lectura automática. Por eso se usó el glosario oficial.

### H-67 🟡 · La página «Real vs simulado» era incompleta y confusa

**Evidencia** (navegador):
- El contador «Declarados supuestos» decía **1**, porque solo contaba un dato de `contexto_real`. En realidad hay 27 supuestos documentados.
- Los umbrales SBS por tipo de crédito se mostraban como «—».
- Había una errata: «El calibrate usa».
- La lista de supuestos solo estaba en un enlace a Markdown.

**Corrección:**
- El contador dice «27 supuestos documentados · 47 valores con origen supuesto».
- Hay una tabla nueva con **todos los supuestos** (ID, tema y valor), leída de `docs/SUPUESTOS.md` (`lib/supuestos.ts`). Si se agrega un supuesto al documento, aparece en la pantalla sin tocar código.
- Los valores agrupados se muestran completos.
- Las cifras derivadas dicen «real · derivado», como pide la guía del docente.
- La meta dice «propuesta del grupo (S-20)».

### H-69 🔵 · Dos valores sin origen o sin fuente pública

- `calibration.formula_origen` no tenía `origen`.
- `serie_cmac_nov25_csv` no nombraba su fuente pública. Ahora dice: «datos SBS citados en la Memoria Anual 2025 y en PCR dic-2025».

### H-70 🔵 · La guía del docente tenía un π' desactualizado

**Evidencia.** `docs/GUIA_DOCENTE.md` decía «corrección de prior de 30 % a 4,4 %», pero desde A1 el supuesto S-16 es 15 %.

**Corrección.** Ahora dice 15 %, con la explicación.

---

## 3. Prueba nueva

`tests/datos-fuentes.test.ts` (9 comprobaciones, corre con `npm test`). Comprueba que:
- cada valor de la configuración declara su origen;
- cada valor real tiene fuente y cada supuesto tiene justificación;
- cada cifra real del contexto nombra una fuente pública;
- SUPUESTOS.md va de S-01 a S-27 sin saltos y todo S-xx citado existe;
- están los 6 supuestos que pide el prompt;
- S-21 tiene su fuente SBS;
- la meta no es oficial;
- los límites de recarga no están en el código;
- el banner tiene el texto del plan y no hay logos.

Antes de las correcciones, 3 de las 9 comprobaciones fallaban.

## 4. Verificación

- `npm test`: 22 archivos y 124 pruebas en verde. Lint y tipos sin errores, y el build es correcto.
- **Navegador:** la página `/fuentes` muestra 23 cifras reales, 27 supuestos (con su tabla) y las dos tablas SBS completas.
- **HTTP:** una recarga de S/ 10 se rechaza con 400 y el mensaje en español.

## 5. Archivos tocados

- **Configuración y código:**
  - `config/parametros.json`: 2 límites de recarga, la clasificación SBS y 2 orígenes o fuentes completados.
  - `lib/supuestos.ts` (nuevo), `lib/config.ts`, `lib/types.ts`.
  - `app/fuentes/page.tsx`, `app/api/cliente/recarga/route.ts`, `app/cliente/page.tsx`, `app/cliente/billetera/page.tsx`.
  - `components/cliente/formulario-recarga.tsx`.
- **Pruebas:** `tests/datos-fuentes.test.ts` (nuevo).
- **Documentos:**
  - `docs/FUENTES.md` (fila 35), `docs/SUPUESTOS.md` (S-21), `docs/GUIA_DOCENTE.md`.
  - `docs/auditoria/07_datos_fuentes.md`, `docs/auditoria/ESTADO.md`.
