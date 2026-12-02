import { redirect } from "next/navigation";
import { AlertTriangle, BellRing, ListChecks, ShieldAlert, Users } from "lucide-react";
import { BuscadorClientes } from "@/components/analista/buscador-clientes";
import { TablaAlertas } from "@/components/analista/tabla-alertas";
import { TablaCartera } from "@/components/analista/tabla-cartera";
import { calcularAlertas } from "@/lib/alertas";
import { Aviso, EtiquetaOrigen, Kpi, Seccion, Tarjeta } from "@/components/ui";
import { dinero, numero } from "@/components/formato";
import { obtenerSesion } from "@/lib/auth";
import { hoyLima, sumarDias } from "@/lib/config";
import { leerBase } from "@/lib/db/store";
import type { ParametrosUrl } from "@/lib/paginacion";
import {
  cuotasEnSeguimiento,
  fichaCliente,
  filtrarCuotas,
  indiceClientes,
  indicesCartera,
  leerFiltrosCartera,
  paginarAlertas,
} from "@/lib/vistas/cartera";

export const dynamic = "force-dynamic";

export default async function CarteraPage({ searchParams }: { searchParams: Promise<ParametrosUrl> }) {
  const sesion = await obtenerSesion();
  if (!sesion || (sesion.rol !== "analista" && sesion.rol !== "admin")) redirect("/login");
  const filtros = leerFiltrosCartera(await searchParams);
  const db = await leerBase();
  const hoy = hoyLima();
  const limite = sumarDias(hoy, 30);

  // Auditoría A9 (H-76): índices una sola vez y solo la página visible hacia el navegador.
  const ix = indicesCartera(db);
  const alertas = paginarAlertas(calcularAlertas(db, hoy), filtros);
  const filas = cuotasEnSeguimiento(db, ix, hoy);
  const pagina = filtrarCuotas(filas, filtros);
  const { lista, coincidencias } = indiceClientes(db, ix, filtros.buscarCliente);
  const elegido = filtros.cliente && ix.cliente.has(filtros.cliente) ? filtros.cliente : lista[0]?.id;
  const ficha = elegido ? fichaCliente(ix, elegido) : null;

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
          <TablaAlertas
            alertas={alertas.filas}
            total={alertas.total}
            filtradas={alertas.filtradas}
            pagina={alertas.pagina}
            paginas={alertas.paginas}
            nivel={filtros.nivel}
            sinRecordatorio={alertas.sinRecordatorio}
          />
        </Tarjeta>

        <Tarjeta
          titulo="Cuotas próximas y vencidas"
          descripcion="Próximos 30 días y vencidas con hasta 120 días de atraso (las de más atraso están castigadas, S-21). Selecciona varias y envía recordatorios en una sola operación."
          icono={<ListChecks size={18} />}
        >
          <TablaCartera
            filas={pagina.filas}
            total={filas.length}
            pagina={pagina.pagina}
            paginas={pagina.paginas}
            filtradas={pagina.filtradas}
            filtros={{ q: filtros.q, banda: filtros.banda, estado: filtros.estado }}
          />
        </Tarjeta>

        <Tarjeta
          titulo="Ficha de clientes"
          descripcion="Perfil UCI, billetera, préstamos, solicitudes y opiniones de IA guardadas en la base simulada."
          icono={<Users size={18} />}
        >
          <BuscadorClientes
            indice={lista}
            coincidencias={coincidencias}
            total={db.clientes.length}
            ficha={ficha}
            buscar={filtros.buscarCliente}
          />
        </Tarjeta>
      </div>
    </Seccion>
  );
}
