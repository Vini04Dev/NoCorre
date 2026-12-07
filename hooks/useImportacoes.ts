"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CHAVES_LANCAMENTOS } from "./useMovimentacoes";
import type { CopiaLida } from "@/lib/copia";
import { chaveRepetido, normalizar, type Registros } from "@/lib/importar";
import { criarClienteNavegador } from "@/lib/supabase/cliente";
import { traduzirErroBanco } from "@/lib/supabase/erros-banco";

/**
 * Gravar e desfazer importações. Tudo passa pelo cliente do Supabase (os
 * valores vão separados do comando, sem como virar SQL) e pela RLS (só grava
 * na conta de quem está logado). Cada importação leva um uuid em todas as
 * linhas, e desfazer apaga as linhas com aquela marca.
 */

const LOTE = 200;
const CHAVE = ["importacoes"];
const TABELAS = ["receitas", "despesas", "entradas"] as const;

export type Importacao = { id: string; quando: Date; total: number };

/** Importações feitas, da mais recente para a mais antiga. */
export function useImportacoes() {
  return useQuery({
    queryKey: CHAVE,
    queryFn: async (): Promise<Importacao[]> => {
      const supabase = criarClienteNavegador();
      const grupos = new Map<string, Importacao>();
      for (const tabela of TABELAS) {
        const { data, error } = await supabase.from(tabela).select("importacao_id, created_at").not("importacao_id", "is", null).limit(20000);
        // Sem a migration a coluna não existe: nenhuma importação para listar.
        if (error) return [];
        for (const linha of data) {
          const id = linha.importacao_id!;
          const atual = grupos.get(id) ?? { id, quando: new Date(linha.created_at), total: 0 };
          atual.total += 1;
          grupos.set(id, atual);
        }
      }
      return [...grupos.values()].sort((a, b) => b.quando.getTime() - a.quando.getTime());
    },
  });
}

/** Lançamentos que já existem entre as datas, como chaves de repetido. */
export async function chavesExistentes(inicio: Date, fim: Date) {
  const supabase = criarClienteNavegador();
  const chaves = new Set<string>();
  const de = inicio.toISOString();
  const ate = new Date(fim.getTime() + 86400000).toISOString();
  const consultas = [
    { tabela: "receitas", campos: "data_hora, valor_total, observacao" },
    { tabela: "despesas", campos: "data_hora, valor_total, observacao" },
    { tabela: "entradas", campos: "data_hora, valor, descricao" },
  ] as const;
  for (const { tabela, campos } of consultas) {
    for (let pagina = 0; ; pagina += 1000) {
      const { data, error } = await supabase.from(tabela).select(campos).gte("data_hora", de).lt("data_hora", ate).range(pagina, pagina + 999);
      if (error) {
        if (tabela === "entradas") break;
        throw new Error(traduzirErroBanco(error));
      }
      for (const l of data as unknown as { data_hora: string; valor_total?: number | null; valor?: number; observacao?: string | null; descricao?: string }[]) {
        chaves.add(chaveRepetido(new Date(l.data_hora), l.valor_total ?? l.valor ?? 0, l.observacao ?? l.descricao ?? ""));
      }
      if (data.length < 1000) break;
    }
  }
  return chaves;
}

type Supabase = ReturnType<typeof criarClienteNavegador>;

/** Cria as categorias que faltam. Repetida (mesmo nome) não é erro: já existe. */
async function criarCategorias(supabase: Supabase, novas: Registros["categoriasNovas"]) {
  for (const categoria of novas) {
    const { error } = await supabase.from("categorias").insert(categoria);
    if (error && error.code !== "23505") throw new Error(traduzirErroBanco(error));
  }
}

async function inserirEmLotes<T extends Record<string, unknown>>(supabase: Supabase, tabela: (typeof TABELAS)[number], linhas: T[], importacaoId: string) {
  for (let i = 0; i < linhas.length; i += LOTE) {
    const lote = linhas.slice(i, i + LOTE).map((l) => ({ ...l, importacao_id: importacaoId }));
    // O tipo de cada tabela é conferido em montarRegistros/lerCopia; aqui é só o envio.
    const { error } = await supabase.from(tabela).insert(lote as never);
    if (error) throw new Error(traduzirErroBanco(error));
  }
}

async function apagarImportacao(supabase: Supabase, importacaoId: string) {
  for (const tabela of TABELAS) {
    const { error } = await supabase.from(tabela).delete().eq("importacao_id", importacaoId);
    if (error) throw new Error(traduzirErroBanco(error));
  }
}

/** Clientes da cópia que ainda não existem são criados; devolve nome normalizado → id. */
async function clientesDaCopia(supabase: Supabase, copia: CopiaLida) {
  const { data, error } = await supabase.from("clientes").select("id, nome");
  if (error) throw new Error(traduzirErroBanco(error));
  const ids = new Map(data.map((c) => [normalizar(c.nome), c.id]));
  const usados = new Set(copia.receitas.map((r) => normalizar(r.cliente)));
  for (const cliente of copia.clientes.values()) {
    const chave = normalizar(cliente.nome);
    if (ids.has(chave) || !usados.has(chave)) continue;
    const criado = await supabase.from("clientes").insert(cliente).select("id").single();
    if (criado.error) throw new Error(traduzirErroBanco(criado.error));
    ids.set(chave, criado.data.id);
  }
  return ids;
}

export type Gravacao =
  | { origem: "planilha"; registros: Registros }
  | { origem: "copia"; copia: CopiaLida; marcadas: { receitas: Set<number>; despesas: Set<number>; entradas: Set<number> } };

export function useGravarImportacao() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (gravacao: Gravacao) => {
      const supabase = criarClienteNavegador();
      const importacaoId = crypto.randomUUID();
      let registros: Registros;
      if (gravacao.origem === "copia") {
        const { copia, marcadas } = gravacao;
        const ids = await clientesDaCopia(supabase, copia);
        registros = {
          receitas: copia.receitas.flatMap(({ cliente, ...r }, i) => {
            const cliente_id = ids.get(normalizar(cliente));
            return marcadas.receitas.has(i) && cliente_id ? [{ ...r, cliente_id }] : [];
          }),
          despesas: copia.despesas.filter((_, i) => marcadas.despesas.has(i)),
          entradas: copia.entradas.filter((_, i) => marcadas.entradas.has(i)),
          categoriasNovas: copia.categorias,
        };
      } else registros = gravacao.registros;

      await criarCategorias(supabase, registros.categoriasNovas);
      try {
        await inserirEmLotes(supabase, "receitas", registros.receitas, importacaoId);
        await inserirEmLotes(supabase, "despesas", registros.despesas, importacaoId);
        await inserirEmLotes(supabase, "entradas", registros.entradas, importacaoId);
      } catch (erro) {
        // Falhou no meio: tira o que já entrou, para não ficar importação pela metade.
        await apagarImportacao(supabase, importacaoId).catch(() => undefined);
        throw erro;
      }
      return { importacaoId, total: registros.receitas.length + registros.despesas.length + registros.entradas.length };
    },
    onSuccess: () => {
      [...CHAVES_LANCAMENTOS, CHAVE, ["categorias"], ["clientes"]].forEach((queryKey) => queryClient.invalidateQueries({ queryKey }));
    },
  });
}

export function useDesfazerImportacao() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (importacaoId: string) => apagarImportacao(criarClienteNavegador(), importacaoId),
    onSuccess: () => [...CHAVES_LANCAMENTOS, CHAVE].forEach((queryKey) => queryClient.invalidateQueries({ queryKey })),
  });
}
