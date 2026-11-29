import type { ReactNode } from "react";
import Link from "next/link";

/** Lector mínimo de Markdown para los documentos versionados del repositorio.
 *  No interpreta HTML: todo se convierte a elementos React (React escapa el texto).
 *  Soporta encabezados, párrafos, listas anidadas, citas, reglas, código
 *  (fenced e indentado) y tablas, que es lo que usan los documentos del proyecto. */

function urlSegura(destino: string): boolean {
  return /^https?:\/\//i.test(destino) || destino.startsWith("/") || destino.startsWith("#");
}

function enLinea(texto: string): ReactNode[] {
  const patron = /(\*\*[^*\n]+\*\*|`[^`\n]+`|\[[^\]\n]+\]\([^)\n]+\)|\*[^*\n]+\*)/g;
  const salida: ReactNode[] = [];
  let cursor = 0;
  let coincidencia: RegExpExecArray | null;
  while ((coincidencia = patron.exec(texto)) !== null) {
    if (coincidencia.index > cursor) salida.push(texto.slice(cursor, coincidencia.index));
    const token = coincidencia[0];
    const clave = `t${coincidencia.index}`;
    if (token.startsWith("**")) {
      salida.push(<strong key={clave}>{token.slice(2, -2)}</strong>);
    } else if (token.startsWith("`")) {
      salida.push(<code key={clave} className="rounded bg-fondo px-1 py-0.5 text-[0.9em] text-celeste">{token.slice(1, -1)}</code>);
    } else if (token.startsWith("*")) {
      salida.push(<em key={clave}>{token.slice(1, -1)}</em>);
    } else {
      const partes = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      if (partes && urlSegura(partes[2])) {
        const externa = /^https?:\/\//i.test(partes[2]);
        salida.push(externa ? (
          <a key={clave} href={partes[2]} target="_blank" rel="noreferrer" className="text-celeste underline underline-offset-2">{partes[1]}</a>
        ) : (
          <Link key={clave} href={partes[2]} className="text-celeste underline underline-offset-2">{partes[1]}</Link>
        ));
      } else {
        salida.push(token);
      }
    }
    cursor = coincidencia.index + token.length;
  }
  if (cursor < texto.length) salida.push(texto.slice(cursor));
  return salida;
}

function celdas(linea: string): string[] {
  return linea.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());
}

function esSeparador(linea: string): boolean {
  return /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?\s*$/.test(linea);
}

interface NodoLista {
  items: { texto: string; hijos?: NodoLista }[];
  ordenada: boolean;
}

function indentacion(texto: string): number {
  return texto.replace(/\t/g, "    ").match(/^\s*/)?.[0].length ?? 0;
}

function parseLista(lineas: string[], inicio: number): { nodo: NodoLista; siguiente: number } {
  const raiz: NodoLista = { items: [], ordenada: /^\s*\d+\./.test(lineas[inicio]) };
  const pila: NodoLista[] = [raiz];
  const niveles: number[] = [indentacion(lineas[inicio])];
  let i = inicio;
  while (i < lineas.length) {
    const coincidencia = /^(\s*)([-*+]|\d+\.)\s+(.*)$/.exec(lineas[i]);
    if (!coincidencia) {
      // Continuación de texto del último ítem (línea indentada sin marcador).
      if (pila.length > 1 && /^\s{2,}\S/.test(lineas[i])) {
        const ultimo = pila[pila.length - 1].items.at(-1);
        if (ultimo) { ultimo.texto += ` ${lineas[i].trim()}`; i++; continue; }
      }
      break;
    }
    const nivel = indentacion(coincidencia[1]);
    if (nivel > niveles[niveles.length - 1]) {
      const ultimo = pila[pila.length - 1].items.at(-1);
      if (ultimo) {
        ultimo.hijos = { items: [], ordenada: /^\s*\d+\./.test(lineas[i]) };
        pila.push(ultimo.hijos);
        niveles.push(nivel);
      }
    } else {
      while (niveles.length > 1 && nivel < niveles[niveles.length - 1]) {
        pila.pop();
        niveles.pop();
      }
    }
    pila[pila.length - 1].items.push({ texto: coincidencia[3] });
    i++;
  }
  return { nodo: raiz, siguiente: i };
}

function renderLista(nodo: NodoLista, clave: string): ReactNode {
  const contenido = nodo.items.map((item, n) => (
    <li key={n} className="pl-1">
      {enLinea(item.texto)}
      {item.hijos ? renderLista(item.hijos, `${clave}-${n}`) : null}
    </li>
  ));
  return nodo.ordenada ? (
    <ol key={clave} className="my-3 list-decimal space-y-1 pl-5 text-sm text-texto">{contenido}</ol>
  ) : (
    <ul key={clave} className="my-3 list-disc space-y-1 pl-5 text-sm text-texto">{contenido}</ul>
  );
}

function esMarkdownLista(linea: string): boolean {
  return /^\s*([-*+]|\d+\.)\s+/.test(linea);
}

export function VisorMarkdown({ contenido }: { contenido: string }) {
  const lineas = contenido.replace(/\r\n/g, "\n").split("\n");
  const bloques: ReactNode[] = [];
  let i = 0;

  while (i < lineas.length) {
    const linea = lineas[i];

    if (!linea.trim()) { i++; continue; }

    if (linea.startsWith("```")) {
      const idioma = linea.slice(3).trim();
      const codigo: string[] = [];
      i++;
      while (i < lineas.length && !lineas[i].startsWith("```")) { codigo.push(lineas[i]); i++; }
      if (i < lineas.length) i++;
      bloques.push(
        <div key={bloques.length} className="overflow-x-auto rounded-xl border border-borde bg-fondo p-4">
          {idioma && <p className="mb-2 text-xs uppercase tracking-wide text-texto-suave">{idioma}</p>}
          <pre className="whitespace-pre-wrap text-xs leading-relaxed text-texto"><code>{codigo.join("\n")}</code></pre>
        </div>,
      );
      continue;
    }

    // Bloque de código indentado (4 espacios o tabulador).
    if (/^( {4}|\t)/.test(linea) && !esMarkdownLista(linea)) {
      const codigo: string[] = [];
      while (i < lineas.length && (/^( {4}|\t)/.test(lineas[i]) || !lineas[i].trim())) {
        codigo.push(lineas[i].replace(/^( {4}|\t)/, ""));
        i++;
      }
      bloques.push(
        <pre key={bloques.length} className="my-4 overflow-x-auto rounded-xl border border-borde bg-fondo p-4 text-xs leading-relaxed text-texto"><code>{codigo.join("\n").trimEnd()}</code></pre>,
      );
      continue;
    }

    const encabezado = /^(#{1,6})\s+(.*)$/.exec(linea);
    if (encabezado) {
      const nivel = encabezado[1].length;
      const clases = [
        "mt-8 mb-3 text-2xl font-semibold text-texto first:mt-0",
        "mt-7 mb-3 text-xl font-semibold text-texto",
        "mt-6 mb-2 text-lg font-semibold text-texto",
        "mt-5 mb-2 text-base font-semibold text-texto",
        "mt-4 mb-1 text-sm font-semibold text-texto",
        "mt-4 mb-1 text-xs font-semibold uppercase tracking-wide text-texto-suave",
      ];
      const Tag = `h${nivel}` as "h1" | "h2" | "h3" | "h4" | "h5" | "h6";
      bloques.push(<Tag key={bloques.length} className={clases[nivel - 1]}>{enLinea(encabezado[2])}</Tag>);
      i++;
      continue;
    }

    if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(linea)) {
      bloques.push(<hr key={bloques.length} className="my-6 border-borde" />);
      i++;
      continue;
    }

    if (linea.startsWith(">")) {
      const citas: string[] = [];
      while (i < lineas.length && lineas[i].startsWith(">")) { citas.push(lineas[i].replace(/^>\s?/, "")); i++; }
      bloques.push(
        <blockquote key={bloques.length} className="my-4 rounded-r-xl border-l-4 border-celeste bg-celeste/10 px-4 py-3 text-sm text-texto">
          {citas.map((c, n) => <p key={n}>{enLinea(c)}</p>)}
        </blockquote>,
      );
      continue;
    }

    if (linea.trim().startsWith("|") && i + 1 < lineas.length && esSeparador(lineas[i + 1])) {
      const cabecera = celdas(linea);
      i += 2;
      const filas: string[][] = [];
      while (i < lineas.length && lineas[i].trim().startsWith("|")) { filas.push(celdas(lineas[i])); i++; }
      bloques.push(
        <div key={bloques.length} className="my-4 overflow-x-auto rounded-xl border border-borde">
          <table className="tabla-datos w-full min-w-[36rem] text-left text-xs">
            <thead className="bg-fondo/70 text-texto-suave">
              <tr>{cabecera.map((c, n) => <th key={n} scope="col" className="px-3 py-2 font-semibold">{enLinea(c)}</th>)}</tr>
            </thead>
            <tbody>
              {filas.map((fila, n) => (
                <tr key={n} className="border-t border-borde/60">
                  {cabecera.map((_, c) => <td key={c} className="px-3 py-2 align-top">{enLinea(fila[c] ?? "")}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    if (esMarkdownLista(linea)) {
      const { nodo, siguiente } = parseLista(lineas, i);
      bloques.push(renderLista(nodo, `lista-${bloques.length}`));
      i = siguiente;
      continue;
    }

    const parrafo: string[] = [];
    while (i < lineas.length && lineas[i].trim() &&
      !lineas[i].startsWith("```") && !/^(#{1,6})\s/.test(lineas[i]) &&
      !lineas[i].startsWith(">") && !lineas[i].trim().startsWith("|") &&
      !esMarkdownLista(lineas[i]) && !/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(lineas[i]) &&
      !/^( {4}|\t)/.test(lineas[i])) {
      parrafo.push(lineas[i]);
      i++;
    }
    bloques.push(<p key={bloques.length} className="my-3 text-sm leading-relaxed text-texto">{enLinea(parrafo.join(" "))}</p>);
  }

  return <article className="max-w-4xl">{bloques}</article>;
}
