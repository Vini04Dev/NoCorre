import type { Celula, Tabela } from "./arquivos/planilha";
import { dataDoExcel } from "./arquivos/planilha";

/**
 * Importação: transformar linhas de qualquer planilha ou extrato em
 * lançamentos do No Corre!. Este arquivo não fala com o banco: lê, entende e
 * classifica. Tudo que vem do arquivo é dado (texto, número, data), validado
 * com as mesmas regras do banco antes de chegar lá.
 */

// ------------------------------------------------------------------ texto

/** Sem acento, minúsculo, sem espaço sobrando. */
export function normalizar(texto: string) {
  return texto.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();
}

/** "🚖 Transporte" → "Transporte": apps de finanças põem emoji no nome da categoria. */
export function semEmoji(texto: string) {
  return texto
    .replace(/[\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Emoji_Component}️‍]/gu, (ch) => (/[0-9#*]/.test(ch) ? ch : ""))
    .replace(/\s+/g, " ")
    .trim();
}

/** Texto limpo e cortado no tamanho da coluna do banco, sem caracteres de controle. */
export function cortar(texto: string, maximo: number) {
  return texto.replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim().slice(0, maximo).trim();
}

function texto(celula: Celula | undefined) {
  if (celula === null || celula === undefined) return "";
  if (celula instanceof Date) return celula.toLocaleDateString("pt-BR");
  return String(celula).trim();
}

// ------------------------------------------------------------------ data e valor

/** Data de uma célula: data do Excel, número de série, ou texto em dd/mm/aaaa, aaaa-mm-dd... */
export function lerData(celula: Celula | undefined): Date | null {
  if (celula instanceof Date) return Number.isNaN(celula.getTime()) ? null : celula;
  if (typeof celula === "number") return celula > 20000 && celula < 80000 ? dataDoExcel(celula) : null;
  const t = texto(celula);
  if (!t) return null;
  let m = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?:[ T,]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  let ano: number, mes: number, dia: number;
  if (m) {
    dia = Number(m[1]);
    mes = Number(m[2]);
    ano = Number(m[3].length === 2 ? `20${m[3]}` : m[3]);
  } else {
    m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
    if (!m) return null;
    ano = Number(m[1]);
    mes = Number(m[2]);
    dia = Number(m[3]);
  }
  // Sem hora, meio-dia: evita que o fuso empurre o lançamento para o dia anterior.
  const [h, mi, s] = m[4] !== undefined ? [Number(m[4]), Number(m[5]), Number(m[6] ?? 0)] : [12, 0, 0];
  const data = new Date(ano, mes - 1, dia, h, mi, s);
  const valida = data.getFullYear() === ano && data.getMonth() === mes - 1 && data.getDate() === dia;
  return valida && ano >= 2000 && ano <= 2100 ? data : null;
}

/**
 * Valor com sinal: aceita "R$ 1.234,56", "1,234.56", "-35,00", "(35,00)",
 * "35,00 D" (débito) e número. Devolve null se não for um valor.
 */
export function lerValor(celula: Celula | undefined): number | null {
  if (typeof celula === "number") return Number.isFinite(celula) ? celula : null;
  let t = texto(celula).replace(/ /g, " ");
  if (!t) return null;
  let negativo = false;
  if (/^\(.*\)$/.test(t)) {
    negativo = true;
    t = t.slice(1, -1);
  }
  const sufixo = t.match(/\s*([DC])$/i);
  if (sufixo) {
    negativo = negativo || sufixo[1].toUpperCase() === "D";
    t = t.slice(0, -sufixo[0].length);
  }
  t = t.replace(/R\$|BRL|\s/gi, "");
  if (t.startsWith("-")) {
    negativo = !negativo;
    t = t.slice(1);
  } else if (t.endsWith("-")) {
    negativo = !negativo;
    t = t.slice(0, -1);
  } else if (t.startsWith("+")) t = t.slice(1);
  if (!/^[\d.,]+$/.test(t)) return null;
  const virgula = t.lastIndexOf(",");
  const ponto = t.lastIndexOf(".");
  if (virgula >= 0 && ponto >= 0) {
    // Os dois: o último é o decimal.
    t = virgula > ponto ? t.replace(/\./g, "").replace(",", ".") : t.replace(/,/g, "");
  } else if (virgula >= 0) {
    t = /,\d{1,2}$/.test(t) && t.split(",").length === 2 ? t.replace(",", ".") : t.replace(/,/g, "");
  } else if (ponto >= 0 && /^\d{1,3}(\.\d{3})+$/.test(t)) {
    t = t.replace(/\./g, "");
  }
  const numero = Number(t);
  if (!Number.isFinite(numero)) return null;
  return negativo ? -numero : numero;
}

/** Texto de uma coluna "tipo" diz se o dinheiro entrou ou saiu? */
export function sentidoDoTexto(valor: string): Sentido | null {
  const t = normalizar(valor);
  if (!t) return null;
  if (/^(receita|entrada|credito|income|recebimento|recebido|deposito|ganho|c|\+)/.test(t)) return "entra";
  if (/^(despesa|saida|debito|expense|pagamento|pago|gasto|d|-)/.test(t)) return "sai";
  return null;
}

// ------------------------------------------------------------------ colunas

export type Sentido = "entra" | "sai";

export type Campo = "data" | "valor" | "descricao" | "categoria" | "tipo" | "detalhes" | "cliente" | "entra" | "sai" | "ignorar";

export const ROTULO_CAMPO: Record<Campo, string> = {
  data: "Data",
  valor: "Valor",
  descricao: "Descrição",
  categoria: "Categoria",
  tipo: "Receita ou despesa",
  detalhes: "Observação",
  cliente: "Cliente",
  entra: "Valor que entrou",
  sai: "Valor que saiu",
  ignorar: "Não usar",
};

/** coluna (índice) → campo */
export type Mapeamento = Record<number, Campo>;

/** Linha do cabeçalho: a primeira, entre as 10 primeiras, com pelo menos dois textos e uma linha depois. */
export function acharCabecalho(tabela: Tabela) {
  for (let i = 0; i < Math.min(10, tabela.length - 1); i++) {
    const textos = tabela[i].filter((c) => typeof c === "string" && c.trim() && lerValor(c) === null && !lerData(c));
    if (textos.length >= 2) return i;
  }
  return 0;
}

const PISTAS: [Campo, RegExp][] = [
  ["data", /^(dia|data|date|quando|dt|data (do )?lancamento|data da transacao)/],
  ["tipo", /(receita\/despesa|tipo|type|natureza|entrada\/saida|income\/expense|credito\/debito)/],
  ["entra", /^(entrada|credito|receita|valor de entrada|credit)s?$/],
  ["sai", /^(saida|debito|despesa|valor de saida|debit)s?$/],
  ["valor", /^(valor|montante|amount|quantia|brl|r\$|preco|total|valor \(r\$\))/],
  ["categoria", /^(categoria|category|grupo|classificacao)/],
  ["descricao", /^(nota|descricao|historico|memo|note|description|lancamento|estabelecimento|titulo|nome)/],
  ["detalhes", /^(detalhes|observacao|obs|comentario|details|anotacao)/],
  ["cliente", /^(cliente|client|pagador|customer)/],
];

/** Moldes de apps conhecidos: reconhecidos pelo cabeçalho, com as colunas já certas. */
const MOLDES: { nome: string; reconhece: (cab: string[]) => boolean; mapear: (cab: string[]) => Mapeamento }[] = [
  {
    // Money Manager (Realbyte): Dia, Conta, Categoria, Subcategoria, Nota, BRL,
    // Receita/Despesa, Etiqueta, Detalhes, Montante, Moeda, Conta (a 2ª "Conta" é o valor).
    nome: "Money Manager",
    reconhece: (cab) => cab.includes("receita/despesa") && cab.includes("nota") && (cab.includes("dia") || cab.includes("date")),
    mapear: (cab) => {
      const m: Mapeamento = {};
      cab.forEach((_, i) => (m[i] = "ignorar"));
      const achar = (...nomes: string[]) => cab.findIndex((c) => nomes.includes(c));
      const valor = cab.findIndex((c, i) => i > achar("nota") && /^(brl|valor|amount|[a-z]{3})$/.test(c) && c !== "moeda");
      m[achar("dia", "date")] = "data";
      m[achar("categoria", "category")] = "categoria";
      m[achar("nota", "note")] = "descricao";
      m[achar("receita/despesa", "income/expense")] = "tipo";
      if (valor >= 0) m[valor] = "valor";
      const detalhes = achar("detalhes", "description");
      if (detalhes >= 0) m[detalhes] = "detalhes";
      return m;
    },
  },
];

/** Sugere o que cada coluna é, pelo nome no cabeçalho (ou pelo molde do app). */
export function sugerirMapeamento(cabecalho: string[]): { mapeamento: Mapeamento; molde?: string } {
  const cab = cabecalho.map((c) => normalizar(c));
  const molde = MOLDES.find((m) => m.reconhece(cab));
  if (molde) return { mapeamento: molde.mapear(cab), molde: molde.nome };
  const mapeamento: Mapeamento = {};
  const usados = new Set<Campo>();
  cab.forEach((nome, i) => {
    const pista = PISTAS.find(([campo, regra]) => !usados.has(campo) && regra.test(nome));
    mapeamento[i] = pista ? pista[0] : "ignorar";
    if (pista) usados.add(pista[0]);
  });
  return { mapeamento };
}

/** O mapeamento tem o mínimo: data e algum valor. */
export function mapeamentoCompleto(m: Mapeamento) {
  const campos = Object.values(m);
  return campos.includes("data") && (campos.includes("valor") || campos.includes("entra") || campos.includes("sai"));
}

// ------------------------------------------------------------------ linhas

/** Uma linha do arquivo, entendida. Valor sempre positivo; o sentido diz se entrou ou saiu. */
export type Item = {
  linha: number;
  data: Date | null;
  valor: number;
  sentido: Sentido;
  descricao: string;
  categoria: string;
  detalhes: string;
  /** Nome do cliente, quando o arquivo tem essa coluna (ex.: extrato do próprio No Corre!). */
  cliente?: string;
  /** Identificador do banco (OFX), para achar repetidos. */
  idBanco?: string;
  erro?: string;
};

/** Teto do numeric(10,2) do banco. */
const VALOR_MAXIMO = 99_999_999.99;

export function interpretar(tabela: Tabela, inicio: number, mapeamento: Mapeamento): Item[] {
  const coluna = (campo: Campo) => Number(Object.entries(mapeamento).find(([, c]) => c === campo)?.[0] ?? -1);
  const [cData, cValor, cDesc, cCat, cTipo, cDet, cEntra, cSai, cCliente] = (
    ["data", "valor", "descricao", "categoria", "tipo", "detalhes", "entra", "sai", "cliente"] as Campo[]
  ).map(coluna);
  const itens: Item[] = [];
  tabela.slice(inicio).forEach((linha, i) => {
    const pegar = (c: number) => (c >= 0 ? linha[c] : null);
    const data = lerData(pegar(cData));
    let valor: number | null = null;
    let sentido: Sentido | null = null;
    if (cEntra >= 0 || cSai >= 0) {
      const entra = lerValor(pegar(cEntra));
      const sai = lerValor(pegar(cSai));
      if (entra) [valor, sentido] = [Math.abs(entra), "entra"];
      else if (sai) [valor, sentido] = [Math.abs(sai), "sai"];
    }
    if (valor === null && cValor >= 0) {
      const v = lerValor(pegar(cValor));
      if (v !== null) {
        const doTipo = cTipo >= 0 ? sentidoDoTexto(texto(pegar(cTipo))) : null;
        valor = Math.abs(v);
        sentido = doTipo ?? (v < 0 ? "sai" : "entra");
      }
    }
    const descricao = cortar(texto(pegar(cDesc)), 200);
    const item: Item = {
      linha: inicio + i + 1,
      data,
      valor: valor ?? 0,
      sentido: sentido ?? "sai",
      descricao,
      categoria: cortar(semEmoji(texto(pegar(cCat))), 50),
      detalhes: cortar(texto(pegar(cDet)), 200),
      cliente: cCliente >= 0 ? cortar(texto(pegar(cCliente)), 100) || undefined : undefined,
    };
    if (!data) item.erro = "Data que não deu para entender";
    else if (valor === null || valor === 0) item.erro = "Sem valor";
    else if (valor > VALOR_MAXIMO) item.erro = "Valor alto demais";
    // Linha totalmente vazia de conteúdo útil (ex.: total no fim) não vira erro: some.
    if (item.erro && !descricao && !item.categoria && valor === null) return;
    itens.push(item);
  });
  return itens;
}

// ------------------------------------------------------------------ classificação

export type Destino = "receita" | "entrada" | "despesa_corre" | "despesa_pessoal" | "ignorar";

export const ROTULO_DESTINO: Record<Destino, string> = {
  receita: "Receita do corre",
  entrada: "Outra entrada",
  despesa_corre: "Despesa do corre",
  despesa_pessoal: "Despesa pessoal",
  ignorar: "Não importar",
};

/** Linhas com a mesma descrição dentro de uma categoria: decidem juntas. */
export type Subgrupo = { chave: string; texto: string; linhas: number[]; destino: Destino; clienteId: string };

/** Linhas da mesma categoria e do mesmo sentido. `nome` é a categoria (ou tipo de entrada) no No Corre!. */
export type Grupo = { chave: string; sentido: Sentido; origem: string; nome: string; subgrupos: Subgrupo[] };

export type Contexto = {
  clientes: { id: string; nome: string }[];
  categoriasReceita: string[];
  categoriasDespesa: string[];
  tiposEntrada: string[];
  doCorre: (categoria: string) => boolean;
};

function acharNome(lista: string[], nome: string) {
  const alvo = normalizar(nome);
  return alvo ? lista.find((n) => normalizar(n) === alvo) : undefined;
}

/** Cliente cujo nome aparece na descrição (ou o contrário), ex.: nota "Gorjeta Central" → cliente "Pizzaria Central". */
export function clienteNaDescricao(descricao: string, clientes: { id: string; nome: string }[]) {
  const d = normalizar(descricao);
  if (d.length < 3) return undefined;
  const palavras = (t: string) => t.split(" ").filter((p) => p.length >= 4);
  return clientes.find((c) => {
    const n = normalizar(c.nome);
    return n.length >= 3 && (d.includes(n) || n.includes(d) || palavras(n).some((p) => palavras(d).includes(p)));
  });
}

/** Agrupa as linhas válidas e sugere para onde vai cada grupo. */
export function agrupar(itens: Item[], ctx: Contexto): Grupo[] {
  const grupos = new Map<string, Grupo>();
  itens.forEach((item, indice) => {
    if (item.erro) return;
    const origem = item.categoria || "Sem categoria";
    const chaveGrupo = `${item.sentido}|${normalizar(origem)}`;
    let grupo = grupos.get(chaveGrupo);
    if (!grupo) {
      grupo = { chave: chaveGrupo, sentido: item.sentido, origem, nome: nomeSugerido(item.sentido, item.categoria, ctx), subgrupos: [] };
      grupos.set(chaveGrupo, grupo);
    }
    const textoSub = item.descricao || "(sem descrição)";
    const chaveSub = normalizar(textoSub);
    let sub = grupo.subgrupos.find((s) => s.chave === chaveSub);
    if (!sub) {
      sub = { chave: chaveSub, texto: textoSub, linhas: [], ...destinoSugerido(item, grupo.nome, ctx) };
      grupo.subgrupos.push(sub);
    }
    sub.linhas.push(indice);
  });
  const lista = [...grupos.values()];
  lista.forEach((g) => g.subgrupos.sort((a, b) => b.linhas.length - a.linhas.length));
  return lista.sort((a, b) => (a.sentido === b.sentido ? total(b) - total(a) : a.sentido === "entra" ? -1 : 1));
}

const total = (g: Grupo) => g.subgrupos.reduce((s, sub) => s + sub.linhas.length, 0);

function nomeSugerido(sentido: Sentido, categoria: string, ctx: Contexto) {
  if (sentido === "sai") return acharNome(ctx.categoriasDespesa, categoria) ?? (categoria || "Outros");
  return acharNome(ctx.categoriasReceita, categoria) ?? acharNome(ctx.tiposEntrada, categoria) ?? (categoria || "Outro");
}

/** Pistas na descrição que vencem a categoria: "Gasolina Moto" é do corre mesmo em "Transporte". */
const PALAVRAS_CORRE = ["moto", "motoca", "capacete", "bau", "antena", "corrente", "relacao", "diaria", "central"];
const PALAVRAS_PESSOAL = ["carro", "supermercado", "mercado", "aluguel", "farmacia"];
const temPalavra = (texto: string, palavras: string[]) => texto.split(" ").some((p) => palavras.includes(p));

function destinoSugerido(item: Item, nome: string, ctx: Contexto): { destino: Destino; clienteId: string } {
  if (item.sentido === "sai") {
    const d = normalizar(item.descricao);
    if (temPalavra(d, PALAVRAS_PESSOAL)) return { destino: "despesa_pessoal", clienteId: "" };
    if (temPalavra(d, PALAVRAS_CORRE)) return { destino: "despesa_corre", clienteId: "" };
    return { destino: ctx.doCorre(nome) ? "despesa_corre" : "despesa_pessoal", clienteId: "" };
  }
  // Coluna de cliente com um nome cadastrado: receita do corre desse cliente.
  const pelaColuna = item.cliente ? ctx.clientes.find((c) => normalizar(c.nome) === normalizar(item.cliente!)) : undefined;
  if (pelaColuna) return { destino: "receita", clienteId: pelaColuna.id };
  // Nome de cliente na descrição: é dinheiro do corre (ex.: "Pizzaria Central" lançado como "Extra").
  const cliente = clienteNaDescricao(item.descricao, ctx.clientes);
  if (cliente) return { destino: "receita", clienteId: cliente.id };
  if (acharNome(ctx.categoriasReceita, item.categoria)) {
    return { destino: "receita", clienteId: ctx.clientes.length === 1 ? ctx.clientes[0].id : "" };
  }
  return { destino: "entrada", clienteId: "" };
}

// ------------------------------------------------------------------ repetidos

/** Mesmo dia, mesmo valor e mesmo texto: provavelmente o mesmo lançamento. */
export function chaveRepetido(data: Date, valor: number, descricao: string) {
  const dia = `${data.getFullYear()}-${data.getMonth() + 1}-${data.getDate()}`;
  return `${dia}|${Math.round(valor * 100)}|${normalizar(descricao)}`;
}

// ------------------------------------------------------------------ registros

export type Registros = {
  receitas: {
    cliente_id: string;
    tipo: string;
    valor_unitario: number;
    quantidade: number;
    status_pagamento: "pago" | "pendente";
    forma_pagamento?: "pix" | "dinheiro" | null;
    data_hora: string;
    observacao: string | null;
  }[];
  despesas: { tipo: string; valor_unitario: number; quantidade: number; data_hora: string; observacao: string | null; do_corre: boolean }[];
  entradas: { tipo: string; descricao: string; valor: number; data_hora: string }[];
  /** Categorias que ainda não existem no app e serão criadas. */
  categoriasNovas: { nome: string; tipo: "receita" | "despesa"; do_corre: boolean }[];
};

/**
 * Categoria da receita do corre: a do grupo, se for uma categoria de receita
 * do app; senão uma que apareça na descrição ("Gorjeta Central" → Gorjeta);
 * senão Entrega. Assim "Extra" de outro app não vira categoria nova à toa.
 */
function tipoReceita(nome: string, descricao: string, categorias: string[]) {
  const doGrupo = acharNome(categorias, nome);
  if (doGrupo) return doGrupo;
  const d = ` ${normalizar(descricao)} `;
  const naDescricao = categorias.find((c) => d.includes(` ${normalizar(c)} `));
  if (naDescricao) return naDescricao;
  return categorias.includes("Entrega") ? "Entrega" : undefined;
}

/** Junta descrição e observação num texto só, no tamanho do banco. */
function observacao(item: Item) {
  return cortar([item.descricao, item.detalhes].filter(Boolean).join(" · "), 200) || null;
}

/**
 * Lançamentos prontos para gravar, a partir das linhas escolhidas. `marcadas`
 * diz quais linhas entram (repetidas começam desmarcadas). Receita sem cliente
 * não entra: a tela não deixa chegar aqui assim.
 */
export function montarRegistros(itens: Item[], grupos: Grupo[], marcadas: Set<number>, ctx: Contexto): Registros {
  const r: Registros = { receitas: [], despesas: [], entradas: [], categoriasNovas: [] };
  const novas = new Map<string, Registros["categoriasNovas"][number]>();
  const conhecidas = { receita: ctx.categoriasReceita, despesa: ctx.categoriasDespesa };
  const categoria = (nome: string, tipo: "receita" | "despesa", doCorre: boolean) => {
    const limpo = cortar(nome, 50) || (tipo === "receita" ? "Entrega" : "Outros");
    const existente = acharNome(conhecidas[tipo], limpo);
    if (existente) return existente;
    const chave = `${tipo}|${normalizar(limpo)}`;
    if (!novas.has(chave)) novas.set(chave, { nome: limpo, tipo, do_corre: tipo === "despesa" && doCorre });
    return novas.get(chave)!.nome;
  };
  for (const grupo of grupos) {
    for (const sub of grupo.subgrupos) {
      for (const indice of sub.linhas) {
        const item = itens[indice];
        if (!marcadas.has(indice) || item.erro || !item.data) continue;
        const data_hora = item.data.toISOString();
        const valor = Math.round(item.valor * 100) / 100;
        if (sub.destino === "receita" && sub.clienteId) {
          r.receitas.push({
            cliente_id: sub.clienteId,
            tipo: tipoReceita(grupo.nome, item.descricao, ctx.categoriasReceita) ?? categoria(grupo.nome, "receita", true),
            valor_unitario: valor,
            quantidade: 1,
            status_pagamento: "pago",
            data_hora,
            observacao: observacao(item),
          });
        } else if (sub.destino === "entrada") {
          const tipo = cortar(grupo.nome, 50) || "Outro";
          r.entradas.push({ tipo, descricao: cortar(item.descricao || item.detalhes || tipo, 60), valor, data_hora });
        } else if (sub.destino === "despesa_corre" || sub.destino === "despesa_pessoal") {
          const doCorre = sub.destino === "despesa_corre";
          r.despesas.push({
            tipo: categoria(grupo.nome, "despesa", doCorre),
            valor_unitario: valor,
            quantidade: 1,
            data_hora,
            observacao: observacao(item),
            do_corre: doCorre,
          });
        }
      }
    }
  }
  r.categoriasNovas = [...novas.values()];
  return r;
}
