import type { Despesa, Entrada, Movimentacao, Receita } from "@/hooks/useMovimentacoes";
import { filtrarSugestoes, normalizar } from "@/lib/sugestoes";
import type { Enums } from "@/types/database";

/** Botões rápidos do Resumo. Outras entradas (salário, bolsa...) só aparecem em "todos". */
export type FiltroRapido = "todos" | "receitas" | "despesas" | "pendentes";

/** Filtros do painel e da busca do Resumo. Lista vazia, cliente vazio ou busca vazia = sem filtro. */
export type Filtros = {
  /** Categorias de receita, de despesa e tipos de outra entrada, juntos. */
  categorias: string[];
  clienteId: string;
  formas: Enums<"forma_pagamento">[];
  situacoes: Enums<"status_pagamento">[];
  /** Despesas do corre, pessoais ou as duas. Ausente em filtros guardados antes deste campo. */
  gastos?: TipoGasto[];
  /** Recebidos do corre (receitas), pessoais (outras entradas) ou os dois. Ausente em filtros guardados antes deste campo. */
  recebidos?: TipoGasto[];
  /** Texto livre da barra de busca (categoria, cliente, descrição ou observação). */
  busca?: string;
};

export type TipoGasto = "corre" | "pessoal";

export const FILTROS_VAZIOS: Filtros = { categorias: [], clienteId: "", formas: [], situacoes: [], gastos: [], recebidos: [], busca: "" };

/** Quantos filtros do painel estão ligados (a busca aparece à parte, na própria barra). */
export function quantidadeFiltrosAtivos(filtros: Filtros) {
  return (
    filtros.categorias.length +
    (filtros.clienteId ? 1 : 0) +
    filtros.formas.length +
    filtros.situacoes.length +
    (filtros.gastos?.length ?? 0) +
    (filtros.recebidos?.length ?? 0)
  );
}

/** Algum filtro ligado, do painel ou da busca. */
export function temFiltro(filtros: Filtros) {
  return quantidadeFiltrosAtivos(filtros) > 0 || Boolean(filtros.busca?.trim());
}

/** O texto da busca aparece em algum destes campos (sem acento, sem maiúscula, em qualquer ponto). */
function bate(busca: string | undefined, campos: (string | null | undefined)[]) {
  const alvo = normalizar(busca ?? "");
  if (!alvo) return true;
  return campos.some((campo) => campo && normalizar(campo).includes(alvo));
}

/**
 * Com algum filtro de "do corre"/"pessoal" ligado (de despesa ou de recebido),
 * cada lançamento só aparece se o seu próprio tipo estiver marcado. Assim
 * "Recebido pessoal" sozinho mostra só as outras entradas, e somado a
 * "Despesa pessoal" mostra as duas.
 */
function origemPassa(filtros: Filtros, lista: TipoGasto[] | undefined, tipo: TipoGasto) {
  if (!filtros.gastos?.length && !filtros.recebidos?.length) return true;
  return Boolean(lista?.includes(tipo));
}

function receitaPassa(receita: Receita, filtros: Filtros) {
  if (!origemPassa(filtros, filtros.recebidos, "corre")) return false;
  if (filtros.categorias.length && !filtros.categorias.includes(receita.tipo)) return false;
  if (filtros.clienteId && receita.cliente_id !== filtros.clienteId) return false;
  if (filtros.formas.length && !(receita.forma_pagamento && filtros.formas.includes(receita.forma_pagamento))) {
    return false;
  }
  if (filtros.situacoes.length && !filtros.situacoes.includes(receita.status_pagamento)) return false;
  return bate(filtros.busca, [receita.tipo, receita.clientes?.nome, receita.observacao]);
}

function despesaPassa(despesa: Despesa, filtros: Filtros) {
  // Despesa não tem cliente, forma de pagamento nem situação: esses filtros a escondem.
  if (filtros.clienteId || filtros.formas.length || filtros.situacoes.length) return false;
  if (!origemPassa(filtros, filtros.gastos, despesa.do_corre === false ? "pessoal" : "corre")) return false;
  if (filtros.categorias.length && !filtros.categorias.includes(despesa.tipo)) return false;
  return bate(filtros.busca, [despesa.tipo, despesa.observacao]);
}

function entradaPassa(entrada: Entrada, filtros: Filtros) {
  // Outra entrada não tem cliente, pagamento nem situação: esses filtros a escondem.
  if (filtros.clienteId || filtros.formas.length || filtros.situacoes.length) return false;
  if (!origemPassa(filtros, filtros.recebidos, "pessoal")) return false;
  if (filtros.categorias.length && !filtros.categorias.includes(entrada.tipo)) return false;
  return bate(filtros.busca, [entrada.tipo, entrada.descricao]);
}

/**
 * Junta receitas, outras entradas e despesas numa lista só, filtrada e ordenada
 * da mais recente para a mais antiga. Cada filtro só vale para quem tem aquele
 * dado (ex.: "Pix" esconde despesas e outras entradas, que não têm pagamento).
 */
export function montarExtrato(
  receitas: Receita[],
  despesas: Despesa[],
  rapido: Exclude<FiltroRapido, "pendentes">,
  filtros: Filtros,
  entradas: Entrada[] = [],
): Movimentacao[] {
  const mostra = (tipo: "receitas" | "entradas" | "despesas") => rapido === "todos" || rapido === tipo;
  // "entradas" nunca é o rápido escolhido: elas só entram em "todos".
  const lista: Movimentacao[] = [
    ...(mostra("entradas") ? entradas.filter((e) => entradaPassa(e, filtros)).map((dados) => ({ tipo: "entrada" as const, dados })) : []),
    ...(mostra("receitas") ? receitas.filter((r) => receitaPassa(r, filtros)).map((dados) => ({ tipo: "receita" as const, dados })) : []),
    ...(mostra("despesas") ? despesas.filter((d) => despesaPassa(d, filtros)).map((dados) => ({ tipo: "despesa" as const, dados })) : []),
  ];
  return lista.sort((a, b) => b.dados.data_hora.localeCompare(a.dados.data_hora));
}

/** Uma sugestão da busca: vira filtro de categoria ou de cliente, ou só texto. */
export type Sugestao =
  | { tipo: "categoria"; valor: string; grupo: string }
  | { tipo: "cliente"; valor: string; rotulo: string; grupo: string }
  | { tipo: "texto"; valor: string; grupo: string };

/**
 * Sugestões para o que está sendo digitado na busca do Resumo, do que já
 * existe: categorias (de receita, de despesa e de outra entrada), clientes e
 * descrições usadas. Mesma regra do campo de despesa (palavra que começa com o
 * texto). Categoria já filtrada e cliente já escolhido não voltam.
 */
export function sugestoesDaBusca(
  digitado: string,
  fontes: {
    receita: string[];
    despesa: string[];
    entrada: string[];
    clientes: { id: string; nome: string }[];
    descricoes: string[];
  },
  filtros: Filtros,
  limite = 7,
): Sugestao[] {
  const categoria = (nomes: string[], grupo: string): Sugestao[] =>
    filtrarSugestoes(
      nomes.filter((n) => !filtros.categorias.includes(n)),
      digitado,
      3,
    ).map((valor) => ({ tipo: "categoria", valor, grupo }));
  const nomesClientes = fontes.clientes.filter((c) => c.id !== filtros.clienteId).map((c) => c.nome);
  const clientes: Sugestao[] = filtrarSugestoes(nomesClientes, digitado, 3).flatMap((nome) => {
    const cliente = fontes.clientes.find((c) => c.nome === nome);
    return cliente ? [{ tipo: "cliente" as const, valor: cliente.id, rotulo: cliente.nome, grupo: "Cliente" }] : [];
  });
  const descricoes: Sugestao[] = filtrarSugestoes(fontes.descricoes, digitado, 2).map((valor) => ({ tipo: "texto", valor, grupo: "Descrição" }));
  return [
    ...categoria(fontes.receita, "Receita"),
    ...categoria(fontes.despesa, "Despesa"),
    ...categoria(fontes.entrada, "Outra entrada"),
    ...clientes,
    ...descricoes,
  ].slice(0, limite);
}
