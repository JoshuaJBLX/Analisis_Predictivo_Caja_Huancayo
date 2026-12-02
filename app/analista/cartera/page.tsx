import { redirect } from "next/navigation";
import { AlertTriangle, BellRing, ListChecks, ShieldAlert, Users } from "lucide-react";
import { BuscadorClientes, type FichaCliente } from "@/components/analista/buscador-clientes";
import { TablaAlertas } from "@/components/analista/tabla-alertas";
import { TablaCartera, type CuotaCartera } from "@/components/analista/tabla-cartera";
import { calcularAlertas } from "@/lib/alertas";
import { Aviso, EtiquetaOrigen, Kpi, Seccion, Tarjeta } from "@/components/ui";
import { dinero, numero } from "@/components/formato";
import { obtenerSesion } from "@/lib/auth";
import { hoyLima, obtenerParametros, sumarDias } from "@/lib/config";
import { leerBase } from "@/lib/db/store";
import { artefactoLogistica } from "@/lib/ml/artifacts";

export const dynamic = "force-dynamic";

export default async function CarteraPage() {
  const sesion = await obtenerSesion();
  if (!sesion || (sesion.rol !== "analista" && sesion.rol !== "admin")) redirect("/login");
  const db = await leerBase();
  const hoy = hoyLima();
  const limite = sumarDias(hoy, 30);

  const porPrestamo = new Map(db.prestamos.map((p) => [p.id, p]));
  const porProducto = new Map(db.productos.map((p) => [p.id, p]));
  const porCliente = new Map(db.clientes.map((c) => [c.id, c]));
  const solicitudesPorCliente = new Map<string, typeof db.solicitudes>();
  for (const s of db.solicitudes) {
    const lista = solicitudesPorCliente.get(s.cliente_id) ?? [];
    lista.push(s);
    solicitudesPorCliente.set(s.cliente_id, lista);
  }

  const bandaDeCliente = (clienteId: string): "Bajo" | "Medio" | "Alto" => {
    const reciente = (solicitudesPorCliente.get(clienteId) ?? [])
      .slice()
      .sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
    return reciente?.banda ?? "Bajo";
  };

  const alertas = calcularAlertas(db, hoy);
  // Las vencidas con más de 120 días de atraso ya están castigadas (S-21): salen del seguimiento.
  const desdeCastigo = sumarDias(hoy, -obtenerParametros().simulacion.dias_castigo);
  const cuotasCercanas = db.cuotas.filter((c) =>
    ((c.estado === "vencida" || c.estado === "parcial") && c.fecha_vencimiento >= desdeCastigo) ||
    (c.estado === "pendiente" && c.fecha_vencimiento <= limite));

  const filas: CuotaCartera[] = cuotasCercanas.map((c) => {
    const prestamo = porPrestamo.get(c.prestamo_id);
    const cliente = prestamo ? porCliente.get(prestamo.cliente_id) : undefined;
    const atraso = Math.max(0, Math.round(
      (Date.parse(`${hoy}T00:00:00Z`) - Date.parse(`${c.fecha_vencimiento}T00:00:00Z`)) / 86_400_000,
    ));
    return {
      id: c.id,
      clienteCodigo: cliente?.codigo ?? "—",
      clienteNombre: cliente ? `${cliente.nombres} ${cliente.apellidos}` : "Cliente no encontrado",
      banda: prestamo?.banda ?? (cliente ? bandaDeCliente(cliente.id) : "Bajo"),
      prestamoId: c.prestamo_id,
      numeroCuota: c.numero,
      vencimiento: c.fecha_vencimiento,
      monto: c.monto,
      estado: c.estado,
      diasAtraso: atraso,
      recordatorioEnviadoEn: c.recordatorio_enviado_en,
    };
  });

  const artefacto = artefactoLogistica();
  const registroUci = (cliente: (typeof db.clientes)[number]) => cliente as unknown as Record<string, unknown>;
  const fichas: FichaCliente[] = db.clientes.map((cliente) => {
    const solicitudes = (solicitudesPorCliente.get(cliente.id) ?? [])
      .slice()
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
    const idsSolicitudes = new Set(solicitudes.map((s) => s.id));
    const registro = registroUci(cliente);
    const prestamos = db.prestamos.filter((p) => p.cliente_id === cliente.id);
    const billetera = db.billeteras.find((b) => b.cliente_id === cliente.id);
    const movimientos = billetera
      ? db.movimientos
        .filter((m) => m.billetera_id === billetera.id)
        .slice()
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .slice(0, 6)
        .map((m) => ({ id: m.id, fecha: m.fecha, tipo: m.tipo, monto: m.monto, descripcion: m.descripcion }))
      : [];
    const opiniones = db.opiniones_ia
      .filter((o) => o.entidad_id === cliente.id || idsSolicitudes.has(o.entidad_id))
      .slice()
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((o) => ({
        id: o.id,
        entidadTipo: o.entidad_tipo,
        proveedor: o.proveedor,
        modelo: o.modelo,
        veredicto: o.veredicto,
        prob: o.prob,
        confianza: o.confianza,
        factores: o.factores,
        explicacion: o.explicacion,
        coincideConML: o.coincide_con_ml,
        fecha: o.fecha,
        error: o.error,
      }));

    return {
      id: cliente.id,
      codigo: cliente.codigo,
      nombre: `${cliente.nombres} ${cliente.apellidos}`,
      dniMask: cliente.dni_mask,
      edad: cliente.edad,
      region: cliente.region,
      ingresoMensual: cliente.ingreso_mensual_soles,
      egresoMensual: cliente.egreso_mensual_soles,
      segmento: cliente.segmento,
      perfilUci: artefacto.features_categoricas.map((clave) => {
        const valor = String(registro[clave] ?? "—");
        return {
          clave,
          etiqueta: artefacto.etiquetas[`${clave}_${valor}`] ?? `${clave.replaceAll("_", " ")}: ${valor}`,
          valor,
        };
      }),
      billetera: billetera ? {
        saldo: billetera.saldo,
        actualizadoAl: billetera.actualizado_al,
        movimientos,
      } : undefined,
      prestamos: prestamos.map((p) => {
        const cuotas = db.cuotas.filter((c) => c.prestamo_id === p.id);
        return {
          id: p.id,
          producto: porProducto.get(p.producto_id)?.nombre ?? p.producto_id,
          monto: p.monto,
          estado: p.estado,
          banda: p.banda,
          fechaDesembolso: p.fecha_desembolso,
          nCuotas: p.n_cuotas,
          cuotasPagadas: cuotas.filter((c) => c.estado === "pagada" || c.estado === "pagada_tarde").length,
          cuotasVencidas: cuotas.filter((c) => c.estado === "vencida").length,
        };
      }),
      solicitudes: solicitudes.slice(0, 8).map((s) => ({
        id: s.id,
        fecha: s.created_at,
        estado: s.estado,
        banda: s.banda,
        probCalibrada: s.prob_calibrada,
      })),
      opiniones,
    };
  });

  const vencidas = filas.filter((f) => f.estado === "vencida").length;
  const totalCercanas = filas.reduce((suma, f) => suma + f.monto, 0);
  const recordatorios = db.recordatorios.length;

  return (
    <Seccion
      titulo="Cartera y cobranza"
      descripcion={`Corte simulado ${hoy} · próximos 30 días y cuotas vencidas · ${sesion.nombre}`}
      acciones={<EtiquetaOrigen origen="simulado" />}
    >
      <div className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Kpi etiqueta="Clientes" valor={numero(db.clientes.length)} nota="Cartera simulada" icono={<Users size={17} />} />
          <Kpi etiqueta="Cuotas en seguimiento" valor={numero(filas.length)} nota={`Hasta ${limite}`} icono={<ListChecks size={17} />} tono="ambar" />
          <Kpi etiqueta="Cuotas vencidas" valor={numero(vencidas)} nota="Requieren cobranza" icono={<AlertTriangle size={17} />} tono="rojo" />
          <Kpi etiqueta="Monto exigible" valor={dinero(totalCercanas, 0)} nota="Próximas + vencidas" icono={<BellRing size={17} />} tono="violeta" />
        </div>

        <Aviso tipo="info">
          Los recordatorios y las fichas se basan en bandas, probabilidades y atributos UCI declarados. La etiqueta
          latente de la simulación permanece solo en la base y nunca se usa en la atención al cliente.
          Se han enviado {numero(recordatorios)} recordatorios en total.
        </Aviso>

        <Tarjeta
          titulo="Alertas de cobranza preventiva · cuotas que vencen en ≤ 7 días"
          descripcion="Ordenadas por riesgo. Regla transparente (S-24): banda del préstamo + atrasos previos del cliente + cobertura de su billetera (saldo / cuota) + días para vencer. No usa la variable latente de la simulación."
          icono={<ShieldAlert size={18} />}
        >
          <TablaAlertas alertas={alertas} />
        </Tarjeta>

        <Tarjeta
          titulo="Cuotas próximas y vencidas"
          descripcion="Próximos 30 días y vencidas con hasta 120 días de atraso (las de más atraso están castigadas, S-21). Selecciona varias y envía recordatorios en una sola operación."
          icono={<ListChecks size={18} />}
        >
          <TablaCartera filas={filas} />
        </Tarjeta>

        <Tarjeta
          titulo="Ficha de clientes"
          descripcion="Perfil UCI, billetera, préstamos, solicitudes y opiniones de IA guardadas en la base simulada."
          icono={<Users size={18} />}
        >
          <BuscadorClientes fichas={fichas} />
        </Tarjeta>
      </div>
    </Seccion>
  );
}
