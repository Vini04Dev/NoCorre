import { abrirZip, criarZip, lerDoZip } from "./zip";

/**
 * Ler e escrever planilhas no aparelho, sem biblioteca: CSV é texto e o .xlsx
 * é um zip de XML. Tudo que vem do arquivo é tratado como dado: fórmulas não
 * são calculadas (vale o último valor salvo) e nada é executado.
 */

/** Uma célula: texto, número, data (já no horário local) ou vazia. */
export type Celula = string | number | Date | null;
export type Tabela = Celula[][];

/** Teto de linhas lidas de uma vez, contra arquivo gigante. */
export const LIMITE_LINHAS = 5000;

// ------------------------------------------------------------------ CSV

/** Texto do arquivo: UTF-8 se for válido, senão o padrão antigo do Excel (Windows-1252). */
export function decodificarTexto(bytes: Uint8Array) {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes).replace(/^﻿/, "");
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

/** Separador mais provável: o que aparece mais vezes, fora de aspas, nas primeiras linhas. */
function separadorProvavel(texto: string) {
  const amostra = texto.slice(0, 4000);
  let melhor = ",";
  let maior = -1;
  for (const sep of [";", ",", "\t", "|"]) {
    let conta = 0;
    let aspas = false;
    for (const ch of amostra) {
      if (ch === '"') aspas = !aspas;
      else if (ch === sep && !aspas) conta++;
    }
    if (conta > maior) {
      maior = conta;
      melhor = sep;
    }
  }
  return melhor;
}

/** CSV no padrão comum (aspas dobradas dentro de campo entre aspas, quebra de linha dentro de aspas). */
export function lerCsv(texto: string): Tabela {
  const sep = separadorProvavel(texto);
  const linhas: Tabela = [];
  let linha: Celula[] = [];
  let campo = "";
  let aspas = false;
  for (let i = 0; i < texto.length; i++) {
    const ch = texto[i];
    if (aspas) {
      if (ch === '"') {
        if (texto[i + 1] === '"') {
          campo += '"';
          i++;
        } else aspas = false;
      } else campo += ch;
    } else if (ch === '"' && campo === "") aspas = true;
    else if (ch === sep) {
      linha.push(campo);
      campo = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && texto[i + 1] === "\n") i++;
      linha.push(campo);
      linhas.push(linha);
      if (linhas.length > LIMITE_LINHAS + 1) throw new Error(`O arquivo tem mais de ${LIMITE_LINHAS} linhas. Divida em partes menores.`);
      linha = [];
      campo = "";
    } else campo += ch;
  }
  if (campo !== "" || linha.length) {
    linha.push(campo);
    linhas.push(linha);
  }
  return linhas.filter((l) => l.some((c) => String(c ?? "").trim() !== ""));
}

/** Célula de CSV: sem fórmula escondida e com aspas quando precisa. */
function celulaCsv(valor: Celula) {
  if (valor === null) return "";
  if (typeof valor === "number") return String(valor).replace(".", ",");
  if (valor instanceof Date) return dataHoraTexto(valor);
  const t = protegerTexto(valor);
  return /[;"\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
}

/**
 * Texto que começa com =, +, -, @, tab ou retorno vira fórmula ao abrir no
 * Excel ("injeção de fórmula"). Um apóstrofo na frente faz o Excel tratar como texto.
 */
export function protegerTexto(texto: string) {
  return /^[=+\-@\t\r]/.test(texto) ? `'${texto}` : texto;
}

/** CSV com ponto e vírgula e vírgula decimal: o Excel em português abre direto. */
export function escreverCsv(linhas: Tabela) {
  return "﻿" + linhas.map((l) => l.map(celulaCsv).join(";")).join("\r\n") + "\r\n";
}

// ------------------------------------------------------------------ XLSX (ler)

function desescapar(xml: string) {
  return xml.replace(/&(lt|gt|quot|apos|amp|#x[0-9a-f]+|#\d+);/gi, (_, e: string) => {
    const nomes: Record<string, string> = { lt: "<", gt: ">", quot: '"', apos: "'", amp: "&" };
    if (nomes[e.toLowerCase()]) return nomes[e.toLowerCase()];
    const codigo = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
    return Number.isFinite(codigo) && codigo > 0 && codigo < 0x110000 ? String.fromCodePoint(codigo) : "";
  });
}

/** Texto de um <si> ou <is>: junta os <t>, sem a parte fonética (<rPh>). */
function textoRico(xml: string) {
  const semFonetica = xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, "");
  return [...semFonetica.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((m) => desescapar(m[1])).join("");
}

/** Formatos de número embutidos do Excel que são data ou hora. */
const FORMATOS_DATA = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 27, 30, 36, 45, 46, 47, 50, 57]);

/** Quais estilos (índice em cellXfs) mostram a célula como data. */
function estilosDeData(styles: string | null) {
  if (!styles) return new Set<number>();
  const proprios = new Map<number, string>();
  for (const m of styles.matchAll(/<numFmt\b[^>]*numFmtId="(\d+)"[^>]*formatCode="([^"]*)"/g)) {
    proprios.set(Number(m[1]), desescapar(m[2]));
  }
  const ehData = (id: number) => {
    if (FORMATOS_DATA.has(id)) return true;
    const codigo = proprios.get(id);
    // Tira trechos entre aspas e colchetes ("R$", [Red]) antes de procurar d, m, y, h.
    return codigo ? /[dmyhs]/i.test(codigo.replace(/"[^"]*"|\[[^\]]*\]/g, "")) : false;
  };
  const datas = new Set<number>();
  const xfs = styles.match(/<cellXfs\b[\s\S]*?<\/cellXfs>/)?.[0] ?? "";
  [...xfs.matchAll(/<xf\b([^>]*)\/?>/g)].forEach((m, indice) => {
    const id = Number(m[1].match(/numFmtId="(\d+)"/)?.[1] ?? 0);
    if (ehData(id)) datas.add(indice);
  });
  return datas;
}

/** Número de série do Excel (dias desde 30/12/1899) para data local, com hora. */
export function dataDoExcel(serie: number) {
  const utc = new Date(Date.UTC(1899, 11, 30) + Math.round(serie * 86400) * 1000);
  return new Date(utc.getUTCFullYear(), utc.getUTCMonth(), utc.getUTCDate(), utc.getUTCHours(), utc.getUTCMinutes(), utc.getUTCSeconds());
}

function coluna(ref: string) {
  let n = 0;
  for (const ch of ref.match(/^[A-Z]+/)?.[0] ?? "A") n = n * 26 + ch.charCodeAt(0) - 64;
  return n - 1;
}

/** Primeira aba de um .xlsx, como tabela. */
export async function lerXlsx(bytes: Uint8Array): Promise<{ aba: string; tabela: Tabela }> {
  const zip = abrirZip(bytes);
  const livro = (await lerDoZip(bytes, zip, "xl/workbook.xml")) ?? "";
  const primeira = livro.match(/<sheet\b[^>]*>/)?.[0] ?? "";
  const aba = desescapar(primeira.match(/name="([^"]*)"/)?.[1] ?? "Planilha");
  const idRel = primeira.match(/r:id="([^"]*)"/)?.[1];
  // Caminho da aba pelo arquivo de relações; sem ele, o nome padrão.
  const rels = (await lerDoZip(bytes, zip, "xl/_rels/workbook.xml.rels")) ?? "";
  const alvo = idRel
    ? [...rels.matchAll(/<Relationship\b[^>]*>/g)].map((m) => m[0]).find((r) => r.includes(`Id="${idRel}"`))?.match(/Target="([^"]*)"/)?.[1]
    : undefined;
  const caminho = alvo ? (alvo.startsWith("/") ? alvo.slice(1) : `xl/${alvo.replace(/^\.\//, "")}`) : "xl/worksheets/sheet1.xml";
  const folha = await lerDoZip(bytes, zip, caminho);
  if (!folha) throw new Error("Não achei a primeira aba da planilha.");

  const compartilhados = [...((await lerDoZip(bytes, zip, "xl/sharedStrings.xml")) ?? "").matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)].map((m) =>
    textoRico(m[1]),
  );
  const datas = estilosDeData(await lerDoZip(bytes, zip, "xl/styles.xml"));

  const tabela: Tabela = [];
  for (const linhaXml of folha.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    if (tabela.length > LIMITE_LINHAS + 1) throw new Error(`A planilha tem mais de ${LIMITE_LINHAS} linhas. Divida em partes menores.`);
    const linha: Celula[] = [];
    for (const c of linhaXml[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const atributos = c[1];
      const dentro = c[2] ?? "";
      const ref = atributos.match(/\br="([A-Z]+)\d+"/)?.[1];
      const tipo = atributos.match(/\bt="([^"]*)"/)?.[1];
      const estilo = Number(atributos.match(/\bs="(\d+)"/)?.[1] ?? -1);
      const v = dentro.match(/<v>([\s\S]*?)<\/v>/)?.[1];
      let valor: Celula = null;
      if (tipo === "s" && v !== undefined) valor = compartilhados[Number(v)] ?? "";
      else if (tipo === "inlineStr") valor = textoRico(dentro);
      else if (tipo === "str" || tipo === "e") valor = v !== undefined ? desescapar(v) : "";
      else if (tipo === "b") valor = v === "1" ? "VERDADEIRO" : "FALSO";
      else if (v !== undefined) {
        const numero = Number(v);
        valor = Number.isFinite(numero) ? (datas.has(estilo) ? dataDoExcel(numero) : numero) : desescapar(v);
      }
      const indice = ref ? coluna(ref) : linha.length;
      while (linha.length < indice) linha.push(null);
      linha[indice] = valor;
    }
    tabela.push(linha);
  }
  return { aba, tabela: tabela.filter((l) => l.some((c) => c !== null && String(c).trim() !== "")) };
}

// ------------------------------------------------------------------ XLSX (escrever)

function escapar(texto: string) {
  return texto
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function letra(indice: number) {
  let s = "";
  for (let n = indice + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}

/** Data local como número de série do Excel. */
function serieDoExcel(data: Date) {
  const utc = Date.UTC(data.getFullYear(), data.getMonth(), data.getDate(), data.getHours(), data.getMinutes(), data.getSeconds());
  return (utc - Date.UTC(1899, 11, 30)) / 86400000;
}

export type Aba = {
  nome: string;
  linhas: Tabela;
  /** Colunas (índices) com valor em dinheiro, para o formato 0,00. */
  moeda?: number[];
  larguras?: number[];
};

/**
 * Planilha .xlsx com uma aba por item. Texto vai como "texto em linha" (nunca
 * vira fórmula), números como número e datas como data de verdade. A primeira
 * linha de cada aba é o cabeçalho, em negrito.
 */
export function escreverXlsx(abas: Aba[]): Uint8Array {
  const nomeAba = (nome: string, i: number) => nome.replace(/[[\]:*?/\\]/g, " ").slice(0, 31) || `Aba ${i + 1}`;
  const folhas = abas.map((aba, i) => {
    const moeda = new Set(aba.moeda ?? []);
    const cols = aba.larguras?.length
      ? `<cols>${aba.larguras.map((w, c) => `<col min="${c + 1}" max="${c + 1}" width="${w}" customWidth="1"/>`).join("")}</cols>`
      : "";
    const linhas = aba.linhas
      .map((linha, r) => {
        const celulas = linha
          .map((valor, c) => {
            const ref = `${letra(c)}${r + 1}`;
            if (valor === null || valor === "") return "";
            if (r === 0) return `<c r="${ref}" t="inlineStr" s="3"><is><t>${escapar(String(valor))}</t></is></c>`;
            if (valor instanceof Date) return `<c r="${ref}" s="1"><v>${serieDoExcel(valor)}</v></c>`;
            if (typeof valor === "number") return `<c r="${ref}"${moeda.has(c) ? ' s="2"' : ""}><v>${valor}</v></c>`;
            return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${escapar(valor)}</t></is></c>`;
          })
          .join("");
        return `<row r="${r + 1}">${celulas}</row>`;
      })
      .join("");
    return [
      `xl/worksheets/sheet${i + 1}.xml`,
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${cols}<sheetData>${linhas}</sheetData></worksheet>`,
    ] as [string, string];
  });
  const arquivos: [string, string][] = [
    [
      "[Content_Types].xml",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${abas
        .map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`)
        .join("")}</Types>`,
    ],
    [
      "_rels/.rels",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    ],
    [
      "xl/workbook.xml",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${abas
        .map((aba, i) => `<sheet name="${escapar(nomeAba(aba.nome, i))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
        .join("")}</sheets></workbook>`,
    ],
    [
      "xl/_rels/workbook.xml.rels",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${abas
        .map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`)
        .join("")}<Relationship Id="rId${abas.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    ],
    [
      "xl/styles.xml",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="2"><numFmt numFmtId="164" formatCode="dd/mm/yyyy hh:mm"/><numFmt numFmtId="165" formatCode="#,##0.00"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="4"><xf/><xf numFmtId="164" applyNumberFormat="1"/><xf numFmtId="165" applyNumberFormat="1"/><xf fontId="1" applyFont="1"/></cellXfs></styleSheet>`,
    ],
    ...folhas,
  ];
  return criarZip(arquivos);
}

// ------------------------------------------------------------------ util

const dois = (n: number) => String(n).padStart(2, "0");

/** 07/12/2026 14:05 */
export function dataHoraTexto(data: Date) {
  return `${dois(data.getDate())}/${dois(data.getMonth() + 1)}/${data.getFullYear()} ${dois(data.getHours())}:${dois(data.getMinutes())}`;
}
