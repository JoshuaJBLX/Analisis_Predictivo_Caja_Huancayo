/** Tipos del sistema RiesgoScore Huancayo.
 * FUENTE DE VERDAD del esquema: supabase/migrations/0001_esquema.sql es su espejo
 * columna por columna (lo verifica tests/esquema.test.ts). Si agregas un campo aquí,
 * agrégalo también en una migración nueva. */

export type Rol = "cliente" | "analista" | "admin";
export type Banda = "Bajo" | "Medio" | "Alto";
export type Segmento =
  | "S1 · Créditos grandes y largos"
  | "S2 · Jóvenes con créditos pequeños"
  | "S3 · Adultos con créditos pequeños";
export type EstadoSolicitud = "pendiente" | "aprobada" | "observada" | "rechazada";
export type EstadoPrestamo = "vigente" | "cancelado" | "en_mora" | "castigado";
export type EstadoCuota = "pendiente" | "pagada" | "pagada_tarde" | "vencida" | "parcial";
export type TipoMovimiento =
  | "ingreso"
  | "egreso"
  | "recarga"
  | "pago_cuota"
  | "desembolso";
export type ProveedorIA = "openrouter" | "gemini";
export type OrigenDato = "generado" | "registrado";

export interface FactorExplicacion {
  etiqueta: string;
  contribucion: number;
  direccion: "sube" | "baja";
}

export interface UsuarioLocal {
  id: string;
  email: string;
  password_hash: string;
  rol: Rol;
  nombre: string;
  cliente_id?: string;
  created_at: string;
}

export interface Cliente {
  id: string;
  codigo: string;
  nombres: string;
  apellidos: string;
  dni_mask: string;
  fecha_nacimiento: string;
  edad: number;
  region: string;
  fecha_registro: string;
  origen: OrigenDato;
  corrida_id?: string;
  perfil_uci_ref?: number;
  sector: string;
  estado_cuenta: string;
  historial_crediticio: string;
  proposito: string;
  ahorro: string;
  antiguedad_empleo: string;
  cuota_sobre_ingreso: string;
  otros_deudores: string;
  anios_residencia: string;
  patrimonio: string;
  otros_planes_pago: string;
  vivienda: string;
  n_creditos_banco: string;
  tipo_empleo: string;
  dependientes: string;
  telefono: string;
  ingreso_mensual_soles: number;
  egreso_mensual_soles: number;
  segmento: Segmento;
  created_at: string;
}

export interface Billetera {
  id: string;
  cliente_id: string;
  saldo: number;
  moneda: "PEN";
  actualizado_al: string;
  created_at: string;
}

export interface Movimiento {
  id: string;
  billetera_id: string;
  fecha: string;
  tipo: TipoMovimiento;
  monto: number;
  medio: string;
  saldo_resultante: number;
  cuota_id?: string;
  descripcion?: string;
  created_at: string;
}

export interface Producto {
  id: string;
  codigo: string;
  nombre: string;
  tipo_sbs: string;
  frecuencias_permitidas: string[];
  plazo_min_meses: number;
  plazo_max_meses: number;
  monto_min_soles: number;
  monto_max_soles: number;
  tea_min: number;
  tea_max: number;
  mezcla_pct: number;
  origen: "real" | "supuesto";
  fuente?: string;
  activo: boolean;
  created_at: string;
}

export interface Solicitud {
  id: string;
  cliente_id: string;
  producto_id: string;
  monto: number;
  plazo_meses: number;
  frecuencia: string;
  n_cuotas: number;
  cuota_estimada: number;
  tea: number;
  prob_riesgo_bruta: number;
  prob_calibrada: number;
  banda: Banda;
  segmento: Segmento;
  factores: FactorExplicacion[];
  estado: EstadoSolicitud;
  analista_id?: string;
  motivo?: string;
  created_at: string;
  decidida_en?: string;
}

export interface Prestamo {
  id: string;
  cliente_id: string;
  solicitud_id: string;
  producto_id: string;
  monto: number;
  tea: number;
  plazo_meses: number;
  frecuencia: string;
  n_cuotas: number;
  fecha_desembolso: string;
  estado: EstadoPrestamo;
  banda: Banda;
  segmento: Segmento;
  /** Solo servidor: nunca se muestra al analista ni se usa en las alertas. */
  destino_latente: "pagador" | "moroso";
  created_at: string;
}

export interface Cuota {
  id: string;
  prestamo_id: string;
  numero: number;
  fecha_vencimiento: string;
  capital: number;
  interes: number;
  monto: number;
  estado: EstadoCuota;
  fecha_pago?: string;
  monto_pagado: number;
  dias_atraso: number;
  recordatorio_enviado_en?: string;
  created_at: string;
}

export interface Recordatorio {
  id: string;
  cuota_id: string;
  analista_id: string;
  fecha: string;
  canal: "app";
  mensaje: string;
  leido: boolean;
  created_at: string;
}

export interface Notificacion {
  id: string;
  usuario_id: string;
  tipo: string;
  texto: string;
  leido: boolean;
  created_at: string;
}

export interface OpinionIA {
  id: string;
  entidad_id: string;
  entidad_tipo: "cliente" | "solicitud" | "cartera" | "chat";
  proveedor: ProveedorIA;
  modelo: string;
  veredicto: "paga" | "no_paga" | "na";
  prob: number | null;
  confianza: "baja" | "media" | "alta";
  factores: string[];
  explicacion: string;
  coincide_con_ml: boolean | null;
  latencia_ms: number;
  error?: string;
  fecha: string;
  created_at: string;
}

export interface Corrida {
  id: string;
  admin_id: string;
  n_clientes: number;
  semilla: number;
  pi_objetivo: number;
  fecha: string;
  duracion_ms: number;
  conteos: Record<string, number>;
  estado: "completada" | "error";
  created_at: string;
}

export interface EstadoSistema {
  id: string;
  ultima_fecha_procesada: string;
  lock: boolean;
  lock_adquirido_en?: string;
  version_modelo_activo: string;
  /** Definición de KPI con la que se calculó kpi_diario (ver VERSION_KPI en lib/generador/kpis.ts). */
  version_kpi?: string;
  created_at: string;
}

export interface Modelo {
  id: string;
  tipo: "oficial_uci" | "reentrenado_simulado";
  fecha: string;
  metricas: Record<string, unknown>;
  coeficientes: Record<string, unknown>;
  activo: boolean;
  created_at: string;
}

export interface Bitacora {
  id: string;
  usuario_id: string;
  accion: string;
  entidad: string;
  detalle: string;
  fecha: string;
  created_at: string;
}

export interface KpiDiario {
  id: string;
  fecha: string;
  mora_simulada: number;
  saldo_vigente: number;
  saldo_atrasado: number;
  cuotas_exigibles: number;
  cuotas_vencidas: number;
  cuotas_pagadas_tiempo: number;
  cuotas_en_riesgo: number;
  recordatorios: number;
  pagos_tras_recordatorio: number;
  created_at: string;
}

export interface Sesion {
  user_id: string;
  email: string;
  rol: Rol;
  nombre: string;
  cliente_id?: string;
}

export interface Database {
  usuarios_locales: UsuarioLocal[];
  perfiles: { id: string; user_id: string; rol: Rol; cliente_id?: string; nombre: string; email?: string; created_at: string }[];
  clientes: Cliente[];
  billeteras: Billetera[];
  movimientos: Movimiento[];
  productos: Producto[];
  solicitudes: Solicitud[];
  prestamos: Prestamo[];
  cuotas: Cuota[];
  recordatorios: Recordatorio[];
  notificaciones: Notificacion[];
  opiniones_ia: OpinionIA[];
  corridas_generador: Corrida[];
  estado_sistema: EstadoSistema[];
  modelos: Modelo[];
  bitacora: Bitacora[];
  kpi_diario: KpiDiario[];
}

export interface Simulacion {
  semilla: number;
  ingreso_base_soles: number;
  ingreso_min_soles: number;
  ingreso_max_soles: number;
  ratio_egreso_ingreso: number;
  egreso_ratio_min: number;
  egreso_ratio_max: number;
  probabilidad_atraso_corto: number;
  atraso_corto_por_frecuencia: Record<string, number>;
  efecto_recordatorio: number;
  ticket_promedio_real: number;
  recarga_media_soles: number;
  /** S-12 (A7, H-27): límites por recarga del cajero simulado. */
  recarga_min_soles: number;
  recarga_max_soles: number;
  /** S-21: atraso (días) desde el cual un préstamo se castiga y sale del ratio de mora. */
  dias_castigo: number;
  /** S-22: proporción de clientes generados con un préstamo en curso a la fecha de generación. */
  proporcion_clientes_activos: number;
  /** S-26: meses de cuotas que el cliente guarda al usar su préstamo. */
  reserva_prestamo_meses: number;
  /** S-26: saldo que el cliente mantiene en la billetera (en meses de ingreso); el excedente se reinvierte. */
  reserva_billetera_meses_ingreso: number;
  region_por_defecto: string;
  max_clientes_por_corrida: number;
  definicion_mora_simulada: string;
  [clave: string]: unknown;
}

export interface Parametros {
  contexto_real: Record<string, unknown>;
  meta_mora: number;
  meta_mora_texto?: string;
  fecha_inicio: string;
  zona_horaria: string;
  productos: Producto[];
  frecuencias: {
    codigo: string;
    dias_entre_cuotas: number;
    plazo_min_meses: number;
    plazo_max_meses: number;
    origen: string;
    fuente?: string;
  }[];
  calibration: {
    pi_origen: number;
    pi_objetivo: number;
    origen: string;
    justificacion?: string;
  };
  simulacion: Simulacion;
  [clave: string]: unknown;
}
