import { NextResponse } from "next/server";
import { z } from "zod";
import { autorizar, errorServidor } from "@/lib/api";
import { obtenerParametros } from "@/lib/config";
import { id, mutarBase } from "@/lib/db/store";
import { redondear } from "@/lib/generador/amortizacion";
import { artefactoLogistica } from "@/lib/ml/artifacts";
import { calcularCuota, calibrar, factoresTop, montoAReferenciaUCI, perfilDesdeCliente, predecir, segmentar } from "@/lib/ml/predict";
import { excedeLimite } from "@/lib/limites";
import { categoriaCreditosBanco, categoriaCuotaIngreso, cuotasPorMes, perfilCompleto } from "@/lib/perfil53";

const esquema = z.object({
  producto_id: z.string().min(1).max(64), monto: z.number().positive().max(10_000_000),
  plazo_meses: z.number().int().positive().max(600), frecuencia: z.enum(["Mensual", "Quincenal", "Semanal", "Diaria"]),
  // Se acepta por compatibilidad, pero se ignora: el n.º de cuotas se calcula en el servidor (A5).
  n_cuotas: z.number().int().positive().max(1000).optional(),
});

export async function POST(request: Request) {
  try {
    const acceso = await autorizar(["cliente"]);
    if ("respuesta" in acceso) return acceso.respuesta;
    const datos = esquema.parse(await request.json());
    const params = obtenerParametros();
    const resultado = await mutarBase((db) => {
      const limite = excedeLimite(db, "crear_solicitud", acceso.sesion.user_id);
      if (limite) return { error: limite, status: 429 };
      const cliente = db.clientes.find((c) => c.id === acceso.sesion.cliente_id);
      const producto = db.productos.find((p) => p.id === datos.producto_id);
      if (!cliente || !producto) return { error: "Cliente o producto no encontrado" };
      if (!producto.frecuencias_permitidas.includes(datos.frecuencia)) return { error: "Frecuencia no permitida para el producto" };
      if (datos.monto < producto.monto_min_soles || datos.monto > producto.monto_max_soles) return { error: "Monto fuera del rango del producto" };
      if (datos.plazo_meses < producto.plazo_min_meses || datos.plazo_meses > producto.plazo_max_meses) return { error: "Plazo fuera del rango del producto" };
      const dias: Record<string, number> = { Mensual: 30, Quincenal: 15, Semanal: 7, Diaria: 1 };
      // Auditoría A5: antes se aceptaba el n.º de cuotas del navegador aunque no cuadrara con el
      // plazo (por ejemplo, 12 meses con 240 cuotas mensuales).
      const nCuotas = Math.min(240, Math.max(1, Math.round((datos.plazo_meses * 30) / (dias[datos.frecuencia] ?? 30))));
      const tea = redondear(producto.tea_min, 4);
      // Plan 5.3 (auditoría A2, H-34): perfil obligatorio y dos atributos CALCULADOS.
      if (!perfilCompleto(cliente)) return { error: "Completa tu perfil (ingreso y preguntas) antes de solicitar un crédito." };
      const cuotaPeriodo = calcularCuota(datos.monto, tea, datos.frecuencia, nCuotas);
      cliente.cuota_sobre_ingreso = categoriaCuotaIngreso(cuotaPeriodo * cuotasPorMes(datos.frecuencia), cliente.ingreso_mensual_soles);
      cliente.n_creditos_banco = categoriaCreditosBanco(db.prestamos.filter((p) => p.cliente_id === cliente.id).length);
      const montoRef = montoAReferenciaUCI(datos.monto, producto.codigo);
      const perfil = { ...perfilDesdeCliente(cliente, datos.plazo_meses, montoRef), edad: cliente.edad };
      const prediccion = predecir(perfil, artefactoLogistica());
      const top = factoresTop(perfil);
      const frec = params.frecuencias.find((f) => f.codigo === datos.frecuencia);
      if (frec && datos.plazo_meses < frec.plazo_min_meses) return { error: "Plazo mínimo no cumplido para la frecuencia" };
      if (frec && datos.plazo_meses > frec.plazo_max_meses) return { error: "Plazo máximo excedido para la frecuencia" };
      const solicitud = {
        id: id(), cliente_id: cliente.id, producto_id: producto.id,
        monto: datos.monto, plazo_meses: datos.plazo_meses, frecuencia: datos.frecuencia,
        n_cuotas: nCuotas, cuota_estimada: redondear(calcularCuota(datos.monto, tea, datos.frecuencia, nCuotas)),
        tea, prob_riesgo_bruta: prediccion.prob_riesgo_bruta,
        prob_calibrada: calibrar(prediccion.prob_riesgo_bruta, params.calibration.pi_origen, params.calibration.pi_objetivo),
        banda: prediccion.banda, segmento: segmentar(datos.plazo_meses, montoRef, cliente.edad),
        factores: [...top.suben, ...top.bajan], estado: "pendiente" as const,
        created_at: new Date().toISOString(),
      };
      db.solicitudes.push(solicitud);
      // Se usan los perfiles (existen en modo local y en Supabase), no usuarios_locales.
      for (const analista of db.perfiles.filter((p) => p.rol === "analista")) {
        db.notificaciones.push({
          id: id(), usuario_id: analista.user_id, tipo: "nueva_solicitud",
          texto: `Nueva solicitud ${cliente.codigo} · banda ${solicitud.banda}`,
          leido: false, created_at: new Date().toISOString(),
        });
      }
      db.bitacora.push({
        id: id(), usuario_id: acceso.sesion.user_id, accion: "crear_solicitud", entidad: solicitud.id,
        detalle: `S/ ${datos.monto} · banda ${solicitud.banda}`,
        fecha: new Date().toISOString(), created_at: new Date().toISOString(),
      });
      return { solicitud };
    });
    if ("error" in resultado) {
      return NextResponse.json({ error: resultado.error }, { status: "status" in resultado && resultado.status === 429 ? 429 : 400 });
    }
    return NextResponse.json({ ok: true, ...resultado });
  } catch (error) {
    return errorServidor(error);
  }
}
