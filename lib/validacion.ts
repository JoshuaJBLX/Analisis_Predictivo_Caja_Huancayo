/** Auditoría A9 (H-18): mensajes de validación en español claro.
 *  Antes zod respondía en inglés («Too small: expected number to be >=50») y la pantalla solo
 *  mostraba «Datos inválidos», sin decir qué campo corregir. Aquí se configura zod en español
 *  (con mensajes propios para los casos comunes) y se arma una frase para la persona usuaria:
 *  «Revisa los datos: El monto debe ser como mínimo 50.» */
import { z } from "zod";

const CAMPOS: Record<string, string> = {
  monto: "El monto",
  n_clientes: "El número de clientes",
  semilla: "La semilla",
  pi_objetivo: "La probabilidad objetivo",
  email: "El correo",
  password: "La contraseña",
  nombres: "El nombre",
  apellidos: "El apellido",
  fecha_nacimiento: "La fecha de nacimiento",
  region: "La región",
  ingreso_mensual_soles: "El ingreso mensual",
  egreso_mensual_soles: "El egreso mensual",
  producto_id: "El producto",
  plazo_meses: "El plazo",
  frecuencia: "La frecuencia",
  n_cuotas: "El número de cuotas",
  motivo: "El motivo",
  decision: "La decisión",
  solicitud_id: "La solicitud",
  cuota_id: "La cuota",
  cuota_ids: "La lista de cuotas",
  mensaje: "El mensaje",
  rol: "El rol",
  entidad_id: "El registro",
  entidad_tipo: "El tipo de registro",
  respuestas: "El cuestionario del perfil",
  modelo_id: "El modelo",
};

const TIPOS: Record<string, string> = {
  number: "un número",
  int: "un número entero",
  string: "un texto",
  boolean: "sí o no",
  array: "una lista",
  object: "un objeto",
  date: "una fecha",
};

type Problema = z.core.$ZodRawIssue;

function limite(valor: unknown): string {
  return typeof valor === "bigint" ? valor.toString() : String(valor);
}

/** Mensaje propio para los casos comunes; si devuelve undefined, zod usa su traducción oficial. */
function mensajeEnEspanol(problema: Problema): string | undefined {
  switch (problema.code) {
    case "invalid_type":
      if (problema.input === undefined) return "Falta completar este dato";
      return `debe ser ${TIPOS[problema.expected] ?? "un valor válido"}`;
    case "too_small": {
      const min = limite(problema.minimum);
      if (problema.origin === "string") return Number(problema.minimum) === 1 ? "no puede quedar en blanco" : `debe tener al menos ${min} caracteres`;
      if (problema.origin === "array" || problema.origin === "set") return `debe tener al menos ${min} elemento${min === "1" ? "" : "s"}`;
      return problema.inclusive === false ? `debe ser mayor que ${min}` : `debe ser como mínimo ${min}`;
    }
    case "too_big": {
      const max = limite(problema.maximum);
      if (problema.origin === "string") return `debe tener como máximo ${max} caracteres`;
      if (problema.origin === "array" || problema.origin === "set") return `debe tener como máximo ${max} elementos`;
      return problema.inclusive === false ? `debe ser menor que ${max}` : `debe ser como máximo ${max}`;
    }
    case "invalid_value":
      return `debe ser una de estas opciones: ${problema.values.map((v) => String(v)).join(", ")}`;
    case "invalid_format":
      if (problema.format === "email") return "debe ser un correo válido (ejemplo: nombre@dominio.pe)";
      if (problema.format === "uuid" || problema.format === "guid") return "no es un identificador válido";
      if (problema.format === "date" || problema.format === "datetime") return "debe ser una fecha válida (AAAA-MM-DD)";
      return "no tiene el formato esperado";
    case "not_multiple_of":
      return `debe ser múltiplo de ${limite(problema.divisor)}`;
    case "unrecognized_keys":
      return `tiene campos no permitidos: ${problema.keys.join(", ")}`;
    default:
      return undefined;
  }
}

z.config(z.locales.es());
z.config({ customError: mensajeEnEspanol });

/** Nombre legible del campo («monto» → «El monto»; «cuota_ids.3» → «La lista de cuotas»). */
export function etiquetaCampo(ruta: PropertyKey[]): string {
  const clave = ruta.find((p) => typeof p === "string") as string | undefined;
  if (!clave) return "El dato";
  return CAMPOS[clave] ?? `El campo «${clave.replaceAll("_", " ")}»`;
}

/** Frase única para mostrar en pantalla, con hasta 3 problemas. */
export function resumenValidacion(error: z.ZodError): string {
  const frases = error.issues.slice(0, 3).map((i) => {
    const mensaje = i.message.trim().replace(/\.$/, "");
    if (!i.path.length) return `${mensaje.charAt(0).toUpperCase()}${mensaje.slice(1)}.`;
    const etiqueta = etiquetaCampo(i.path);
    // Mensajes propios (minúscula): «El monto» + «debe ser como mínimo 50».
    if (/^\p{Ll}/u.test(mensaje)) return `${etiqueta} ${mensaje}.`;
    // Frases completas escritas en el esquema («El ingreso mensual debe ser…») van tal cual.
    if (mensaje.startsWith(etiqueta)) return `${mensaje}.`;
    return `${etiqueta}: ${mensaje}.`;
  });
  const extra = error.issues.length > 3 ? ` (y ${error.issues.length - 3} más)` : "";
  return `Revisa los datos: ${frases.join(" ")}${extra}`;
}
