"use client";

import type { Despesa, Entrada, Receita } from "./useMovimentacoes";
import type { DadosPeriodo } from "@/lib/exportar";
import { criarClienteNavegador } from "@/lib/supabase/cliente";
import { traduzirErroBanco } from "@/lib/supabase/erros-banco";

/**
 * Todos os lançamentos do período, de 1000 em 1000 (o limite por consulta do
 * Supabase): o extrato de um ano inteiro pode passar disso. A RLS devolve só
 * os da pessoa logada.
 */
export async function buscarPeriodoCompleto(inicio: Date, fim: Date): Promise<DadosPeriodo> {
  const supabase = criarClienteNavegador();
  const de = inicio.toISOString();
  const ate = fim.toISOString();
  async function todas<T>(tabela: "receitas" | "despesas" | "entradas", campos: string): Promise<T[]> {
    const linhas: T[] = [];
    for (let pagina = 0; ; pagina += 1000) {
      const { data, error } = await supabase
        .from(tabela)
        .select(campos)
        .gte("data_hora", de)
        .lt("data_hora", ate)
        .order("data_hora")
        .order("id")
        .range(pagina, pagina + 999);
      if (error) {
        // Sem a migration das entradas a tabela não existe: segue sem elas.
        if (tabela === "entradas" && ["42P01", "PGRST205"].includes(error.code)) return linhas;
        throw new Error(traduzirErroBanco(error));
      }
      linhas.push(...(data as unknown as T[]));
      if (data.length < 1000) return linhas;
    }
  }
  const [receitas, despesas, entradas] = await Promise.all([
    todas<Receita>("receitas", "*, clientes(nome)"),
    todas<Despesa>("despesas", "*"),
    todas<Entrada>("entradas", "*"),
  ]);
  return { receitas, despesas, entradas };
}
