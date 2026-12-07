import type { Despesa, Entrada, Receita } from "@/hooks/useMovimentacoes";
import type { Aba, Tabela } from "@/lib/arquivos/planilha";
import { contaComoEntrega } from "@/lib/categorias-padrao";

/**
 * O que sai em cada exportação, já como tabela. Os formatos (CSV, Excel,
 * PDF) só mudam a forma: o conteúdo é este. Os nomes das colunas são os que a
 * importação do próprio app reconhece, então um extrato exportado volta igual.
 */

export type DadosPeriodo = { receitas: Receita[]; despesas: Despesa[]; entradas: Entrada[] };

const centavos = (valor: number | null | undefined) => Math.round((valor ?? 0) * 100);
const reais = (c: number) => c / 100;

const FORMA: Record<string, string> = { pix: "Pix", dinheiro: "Dinheiro" };

export const CABECALHO_EXTRATO = [
  "Data",
  "Tipo",
  "Categoria",
  "Descrição",
  "Cliente",
  "Valor",
  "Situação",
  "Pagamento",
  "Do corre ou pessoal",
  "Carteira",
  "Quantidade",
];

/** Linha por lançamento, do mais antigo para o mais recente. Despesa com valor negativo. */
export function tabelaExtrato(dados: DadosPeriodo, nomeCarteira: (id: string | null) => string): Tabela {
  const linhas: { data: Date; linha: Tabela[number] }[] = [
    ...dados.receitas.map((r) => ({
      data: new Date(r.data_hora),
      linha: [
        new Date(r.data_hora),
        "Receita",
        r.tipo,
        r.observacao ?? "",
        r.clientes?.nome ?? "",
        reais(centavos(r.valor_total)),
        r.status_pagamento === "pago" ? "Recebido" : "Pendente",
        r.forma_pagamento ? FORMA[r.forma_pagamento] : "",
        "Do corre",
        nomeCarteira(r.carteira_id),
        r.quantidade,
      ],
    })),
    ...dados.entradas.map((e) => ({
      data: new Date(e.data_hora),
      linha: [new Date(e.data_hora), "Entrada", e.tipo, e.descricao, "", reais(centavos(e.valor)), "Recebido", "", "Pessoal", nomeCarteira(e.carteira_id), 1],
    })),
    ...dados.despesas.map((d) => ({
      data: new Date(d.data_hora),
      linha: [
        new Date(d.data_hora),
        "Despesa",
        d.tipo,
        d.observacao ?? "",
        "",
        -reais(centavos(d.valor_total)),
        "Pago",
        "",
        d.do_corre === false ? "Pessoal" : "Do corre",
        nomeCarteira(d.carteira_id),
        d.quantidade,
      ],
    })),
  ];
  linhas.sort((a, b) => a.data.getTime() - b.data.getTime());
  return [CABECALHO_EXTRATO, ...linhas.map((l) => l.linha)];
}

export type Resumo = {
  recebidoCorre: number;
  outrasEntradas: number;
  despesasCorre: number;
  despesasPessoais: number;
  pendentes: number;
  saldo: number;
  sobrouDoCorre: number;
  entregas: number;
  porCliente: { nome: string; valor: number; entregas: number }[];
  porCategoriaReceita: { nome: string; valor: number }[];
  porCategoriaDespesa: { nome: string; valor: number; doCorre: boolean }[];
  porTipoEntrada: { nome: string; valor: number }[];
};

function somarPor<T>(lista: T[], chave: (item: T) => string, valor: (item: T) => number) {
  const mapa = new Map<string, number>();
  for (const item of lista) mapa.set(chave(item), (mapa.get(chave(item)) ?? 0) + valor(item));
  return [...mapa].map(([nome, c]) => ({ nome, valor: reais(c) })).sort((a, b) => b.valor - a.valor);
}

/** Resumo do período, com as mesmas regras da Home: só receita paga entra no saldo. */
export function resumir(dados: DadosPeriodo): Resumo {
  const pagas = dados.receitas.filter((r) => r.status_pagamento === "pago");
  const recebido = pagas.reduce((s, r) => s + centavos(r.valor_total), 0);
  const pendentes = dados.receitas.filter((r) => r.status_pagamento !== "pago").reduce((s, r) => s + centavos(r.valor_total), 0);
  const entradas = dados.entradas.reduce((s, e) => s + centavos(e.valor), 0);
  const corre = dados.despesas.filter((d) => d.do_corre !== false).reduce((s, d) => s + centavos(d.valor_total), 0);
  const pessoais = dados.despesas.filter((d) => d.do_corre === false).reduce((s, d) => s + centavos(d.valor_total), 0);
  const clientes = new Map<string, { valor: number; entregas: number }>();
  for (const r of pagas) {
    const nome = r.clientes?.nome ?? "Sem cliente";
    const atual = clientes.get(nome) ?? { valor: 0, entregas: 0 };
    atual.valor += centavos(r.valor_total);
    if (contaComoEntrega(r.tipo)) atual.entregas += r.quantidade;
    clientes.set(nome, atual);
  }
  const despesasPorCategoria = new Map<string, { valor: number; doCorre: boolean }>();
  for (const d of dados.despesas) {
    const chave = `${d.tipo}|${d.do_corre !== false}`;
    const atual = despesasPorCategoria.get(chave) ?? { valor: 0, doCorre: d.do_corre !== false };
    atual.valor += centavos(d.valor_total);
    despesasPorCategoria.set(chave, atual);
  }
  return {
    recebidoCorre: reais(recebido),
    outrasEntradas: reais(entradas),
    despesasCorre: reais(corre),
    despesasPessoais: reais(pessoais),
    pendentes: reais(pendentes),
    saldo: reais(recebido + entradas - corre - pessoais),
    sobrouDoCorre: reais(recebido - corre),
    entregas: dados.receitas.filter((r) => contaComoEntrega(r.tipo)).reduce((s, r) => s + r.quantidade, 0),
    porCliente: [...clientes]
      .map(([nome, c]) => ({ nome, valor: reais(c.valor), entregas: c.entregas }))
      .sort((a, b) => b.valor - a.valor),
    porCategoriaReceita: somarPor(pagas, (r) => r.tipo, (r) => centavos(r.valor_total)),
    porCategoriaDespesa: [...despesasPorCategoria]
      .map(([chave, c]) => ({ nome: chave.split("|")[0], valor: reais(c.valor), doCorre: c.doCorre }))
      .sort((a, b) => b.valor - a.valor),
    porTipoEntrada: somarPor(dados.entradas, (e) => e.tipo, (e) => centavos(e.valor)),
  };
}

/** Relatório em tabela: blocos de chave e valor, um embaixo do outro. */
export function tabelaRelatorio(resumo: Resumo, periodo: string): Tabela {
  const vazio = [null, null, null];
  return [
    ["Relatório", periodo, null],
    vazio,
    ["Saldo do período", resumo.saldo, null],
    ["Recebido do corre", resumo.recebidoCorre, null],
    ["Outras entradas", resumo.outrasEntradas, null],
    ["Despesas do corre", -resumo.despesasCorre, null],
    ["Despesas pessoais", -resumo.despesasPessoais, null],
    ["Sobrou só do corre", resumo.sobrouDoCorre, null],
    ["A receber (pendente)", resumo.pendentes, null],
    ["Entregas", resumo.entregas, null],
    vazio,
    ["Recebido por cliente", "Valor", "Entregas"],
    ...resumo.porCliente.map((c) => [c.nome, c.valor, c.entregas]),
    vazio,
    ["Despesas por categoria", "Valor", "Tipo"],
    ...resumo.porCategoriaDespesa.map((c) => [c.nome, -c.valor, c.doCorre ? "Do corre" : "Pessoal"]),
    ...(resumo.porTipoEntrada.length ? [vazio, ["Outras entradas por tipo", "Valor", null], ...resumo.porTipoEntrada.map((e) => [e.nome, e.valor, null])] : []),
  ];
}

/** Abas do Excel: extrato, ou relatório + extrato. */
export function abasExcel(conteudo: "extrato" | "relatorio", dados: DadosPeriodo, periodo: string, nomeCarteira: (id: string | null) => string): Aba[] {
  const extrato: Aba = {
    nome: "Extrato",
    linhas: tabelaExtrato(dados, nomeCarteira),
    moeda: [5],
    larguras: [17, 10, 18, 32, 22, 12, 11, 11, 16, 16, 11],
  };
  if (conteudo === "extrato") return [extrato];
  return [{ nome: "Relatório", linhas: tabelaRelatorio(resumir(dados), periodo), moeda: [1], larguras: [28, 16, 12] }, extrato];
}

/** Nome de arquivo sem caracteres que dão problema em celular e Windows. */
export function nomeArquivo(base: string, extensao: string) {
  const limpo = base
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[^a-zA-Z0-9-]+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();
  return `no-corre-${limpo}.${extensao}`;
}
