# 02 · Cumplimiento funcional por rol (Prompt A2)

- **Fecha:** 2026-11-29 (America/Lima) · **Rama:** `auditoria-a2` (sale de `auditoria-a1`)
- **Cómo se probó:**
  - con el navegador integrado (clics reales, en 1280 × 900) y con llamadas HTTP a la API;
  - con `next dev` en **modo local** y contraseña de prueba propia, para no ensuciar la base real;
  - al final, las funciones nuevas se volvieron a probar contra el **Supabase real**.
- **Leyenda:**
  - ✅ cumple · ❌ fallaba · 🔧 corregido en A2 (con prueba) · ⏭️ se audita en otro prompt.

---

## 1. Público

| Caso | Esperado (plan) | Obtenido | Estado |
|---|---|---|---|
| Inicio | Qué es, cómo probar, cifras reales con fuente | Carga con cifras reales y fuente, métricas UCI, bandas, segmentos y 3 pasos. Errata «eldataset» | ✅ (errata 🔧) |
| Login | Entrar a cada rol | Funciona con correo y contraseña | ✅ |
| Cuentas demo para el docente | El docente debe poder probar solo | **❌** Decía «la contraseña que define el docente en DEMO_PASSWORD»: el docente no puede saberla (H-32) | 🔧 Botones **«Entrar como cliente / analista / admin»** de un clic, decisión del dueño. Probado en local y en Supabase |
| Registro | Crea la cuenta y entra al portal | Entraba, pero el portal decía «no tiene cliente asociado» (H-29, ver §2) | 🔧 |
| «Fuentes y supuestos» | Tabla real vs simulado completa | Completa, con URL y página por cifra. Detalles menores (contador «Declarados supuestos: 1», un valor «—») | ✅ (detalles ⏭️ A7) |
| Documentos `/docs` | Accesibles | 9 documentos, rutas `/docs/ARCHIVO.md` | ✅ |
| Banner en TODAS las pantallas | Siempre visible | Presente en todas las rutas probadas, incluida la página 404 | ✅ |

## 2. Cliente

| Caso | Esperado | Obtenido | Estado |
|---|---|---|---|
| Ver lo recién registrado / generado | Las páginas muestran lo que guardan las rutas | **❌ 🔴 H-29**: en modo local cada parte del servidor tenía su propia copia de la base y nunca la releía. El admin generaba 150 clientes y su panel seguía en 0; la clienta registrada no veía su cliente | 🔧 Relectura del archivo cuando cambia (`lib/db/store.ts`). Prueba en `tests/store.test.ts` que falla con el código anterior |
| Perfil (formulario 5.3) | Preguntas en lenguaje peruano → categoría UCI; cuota/ingreso y n.º de créditos **calculados**; se pide la primera vez | **❌ 🟠 H-34**: mostraba las categorías alemanas en crudo («Saldo 0 a 200 DM», «Auto nuevo»), dejaba elegir los campos que se deben calcular, no pedía ingreso y no se exigía antes de solicitar. Un cliente nuevo se evaluaba con un perfil por defecto pesimista (banda Alto, 61,9 %) | 🔧 `lib/perfil53.ts` con 13 preguntas, ingreso y gastos; se exige en la primera solicitud; los dos atributos se calculan. Con un perfil sano, la misma solicitud salió **banda Baja (1,8 %)** y cuota/ingreso calculada en 26,6 % → «25 a 35 %» |
| Valor por defecto del registro | Categorías válidas del modelo | `otros_planes_pago = "Ninguna"` no existe en el modelo (la válida es «Ninguno») | 🔧 |
| Recarga en cajero simulado | Teclado numérico, confirmación, saldo y movimiento | S/ 500 con confirmación; saldo, movimiento con fecha de Lima y mensaje correctos | ✅ |
| Solicitud: cuota estimada | Fórmula francesa con la tasa del periodo | S/ 756,46 (8 000 a 12 meses, TEA 26,82 %), verificada a mano; la ruta guarda la misma TEA y cuota | ✅ |
| Solicitud: TEA del producto en pantalla | TEA real del tarifario | **❌ 🔴 H-30**: decía «TEA 0.27 % – 1.14 %», una cifra real mostrada 100 veces más chica | 🔧 «26,82 % – 114,13 %». Prueba en `tests/formato.test.ts` |
| Resultado de la solicitud | Probabilidad, banda, segmento, factores | Completo; avisa que decide el analista | ✅ |
| Aprobación del analista → préstamo | Préstamo, cronograma, desembolso y notificación | 1 préstamo, 12 cuotas, saldo de 500 a 8 500, movimiento de desembolso y notificación | ✅ |
| Cronograma y pago de cuotas | El saldo y el estado se actualizan | 11 cuotas pagadas; saldo final S/ 178,94 = suma de movimientos | ✅ |
| Saldo insuficiente | Mensaje claro | «Saldo insuficiente: tienes S/ 178,94 y la cuota cuesta S/ 756,46. Recarga desde el cajero simulado.» | ✅ |
| Pagar la cuota de otro / pagar dos veces | Rechazo | «Cuota no encontrada» / «La cuota ya está pagada» (400) | ✅ |
| Notificaciones | Pagos, recordatorio y aprobación | Presentes | ✅ |
| Fechas en pantalla | Día de Lima | **❌ 🟡 H-31**: las marcas de tiempo se mostraban en UTC («Actualizado 30/11» siendo 29 en Lima) | 🔧 `fechaCorta` y `fechaHora` en hora de Lima; prueba en `tests/formato.test.ts` |

## 3. Analista

| Caso | Esperado | Obtenido | Estado |
|---|---|---|---|
| Panel de KPIs | Los 9 KPIs del plan 4.3 con fórmula, línea base y meta rotuladas; evolución desde ene-2025 | **❌ 🟠 H-35**: 5 tarjetas sin fórmula ni línea base; «Pagadas a tiempo» como conteo; serie de solo 20 días; nota errónea en «Cuotas en riesgo» | 🔧 Tabla con los 9 KPIs (valor, fórmula, línea base, meta, origen y ✓/✗), con su lógica en `lib/kpis-panel.ts`. Pagos a tiempo en %. Evolución mensual desde ene-2025 |
| Bandeja | Probabilidad, banda, **segmento**, factores, decisión | Faltaba el segmento (🟡). Las solicitudes generadas no tienen factores. Los botones de decisión se desactivan en las ya decididas | 🔧 segmento · ⏭️ factores (A4) |
| Aprobar / observar / rechazar | Funciona y no se decide dos veces | El servidor rechaza una segunda decisión | ✅ |
| Ficha de cliente | Perfil, billetera, préstamos, opiniones | DNI enmascarado, banda, préstamos y opiniones | ✅ |
| **Alertas ≤ 7 días ordenadas por riesgo** | Regla transparente (banda, atrasos, cobertura, días) y acción sugerida, sin `destino_latente` | **❌ 🟠 H-36**: no existía; solo una lista por fecha de 30 días encabezada por deudas castigadas de 589 días | 🔧 `lib/alertas.ts` (regla S-24): 318 cuotas en local, ordenadas por riesgo, con acción sugerida, cobertura, atrasos, envío individual o masivo y paginación. Prueba de que no usa `destino_latente` |
| Recordatorio individual y masivo | Notificación al cliente y registro | Enviado y visible para el cliente; lista vacía → 400; masivo hasta 100 | ✅ |
| IA · segunda opinión / resumen sin claves | Aviso y nada se rompe | «IA generativa no disponible… el ML sigue funcionando» | ✅ |
| IA · chat sin claves | Aviso y nada se rompe | **❌ 🟠 H-33**: error 500 «Error interno del servidor» | 🔧 Respaldo sin IA para las 3 preguntas guiadas («211 cuotas vencen en 7 días», «36 clientes en banda Alto», «mora 5,78 %»); preguntas no reconocidas o inyección → aviso amable (200) |

## 4. Admin

| Caso | Esperado | Obtenido | Estado |
|---|---|---|---|
| Generador 50–300 | Valida N, estima, confirma y solo agrega | N = 49 y 301 → 400. Desde la interfaz: estimación, confirmación y 150 clientes en 0,6 s. Una 2.ª corrida agregó 50 sin tocar los 151 anteriores (huella idéntica) | ✅ |
| Historial de corridas y progreso por lotes | Visibles | No hay lista de corridas en `/admin/generar` (solo el conteo en `/admin`); sin progreso por lotes | ❌ 🟡 (pendiente) |
| Mensaje al terminar de generar | Correcto | Pedía «Poner al día» aunque la cartera ya quedó al día | 🔧 |
| Estado del sistema y «Poner al día» | Funciona; solo el admin | «Datos al día de hoy»; analista → 401 | ✅ |
| Tamaño aproximado de la base | Visible | No se muestra | ❌ 🟡 (pendiente, A9) |
| Modelos: oficial + comparación | Visibles | Comparación de 4 algoritmos visible | ✅ |
| Reentrenar + texto obligatorio | Comparación y texto de 5.4; el oficial sigue activo | El oficial sigue activo. **Faltaba el texto obligatorio (H-11)**. Entrena con UCI y no con la cartera simulada; AUC 0,759 frente a 0,731 | 🔧 texto · ⏭️ A3 |
| Panel de IA | Proveedor, modo doble, **cupo**, probar conexión | Proveedor, modo doble y botón presentes; **sin contador de cupo** (H-10) | ⏭️ A6 |
| Exportar a Power BI | Zip en estrella | POST → `powerbi_export_20261129.zip` con 5 hechos, 8 dimensiones y LEEME | ✅ (validación completa ⏭️ A8) |
| Bitácora | Con filtros | «Bitácora reciente» sin filtros | ❌ 🟡 (pendiente) |

---

## 5. Pruebas nuevas en A2

| Prueba | Cubre |
|---|---|
| `tests/store.test.ts` (+1) | H-29: una copia del módulo ve lo que guardó otra (falla con el código anterior) |
| `tests/formato.test.ts` (3) | H-30 (TEA) y H-31 (fechas en hora de Lima) |
| `tests/perfil53.test.ts` (5) | H-34: cada respuesta es una categoría válida del modelo y cada categoría tiene su respuesta; los cálculos de cuota/ingreso y n.º de créditos |
| `tests/alertas.test.ts` (3) | H-36: puntos, nivel, orden, ventana de 7 días y que **no** usa `destino_latente` |

Resultado: **71 pruebas en verde**; lint, typecheck y build limpios.

## 6. Verificación final contra Supabase real

Con `next dev` apuntando al proyecto `riesgoscore-huancayo`:
- los 3 accesos de un clic → 200 y llegan a su panel (0,6–0,7 s);
- el panel de 9 KPIs y las alertas cargan;
- el chat sin IA responde «mora simulada 5,42 %»;
- 0 errores en el log.

## 7. Pendientes que no bloquean la demo

- 🟡 Historial de corridas, progreso por lotes y tamaño de la base en el admin; bitácora con filtros.
- 🟡 Las solicitudes generadas no tienen factores explicativos (A4).
- 🟡 La lista «Cuotas próximas y vencidas» dibuja más de 1 200 filas sin paginar (A9).
- 🟡 Mensajes de validación en inglés (H-18, A9) y campos sin etiqueta accesible en el registro (A9).
- 🟡 Las billeteras simuladas acumulan saldos muy altos (cobertura de más de 100 veces la cuota), así que la cobertura casi no pesa en las alertas (A4).
