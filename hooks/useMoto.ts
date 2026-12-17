"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { PostgrestError } from "@supabase/supabase-js";
import { COMPONENTES_PADRAO } from "@/lib/moto";
import { criarClienteNavegador } from "@/lib/supabase/cliente";
import { traduzirErroBanco } from "@/lib/supabase/erros-banco";
import type { Tables } from "@/types/database";

export type Componente = Tables<"moto_componentes">;

const CHAVE = ["moto"] as const;

/** Tabela ainda não criada (migration não aplicada): tratar como vazio. */
function tabelaAusente(erro: PostgrestError) {
  return erro.code === "42P01" || erro.code === "PGRST205";
}

/** Quilometragem atual (leitura mais recente do odômetro) e a anterior, para o histórico. */
export function useQuilometragem(ativo = true) {
  return useQuery({
    enabled: ativo,
    queryKey: [...CHAVE, "km"],
    queryFn: async () => {
      const { data, error } = await criarClienteNavegador()
        .from("moto_quilometragem")
        .select("*")
        .order("registrado_em", { ascending: false })
        .limit(60);
      if (error) {
        if (tabelaAusente(error)) return { atual: null, leituras: [] };
        throw new Error(traduzirErroBanco(error));
      }
      return { atual: data[0]?.km ?? null, leituras: data };
    },
  });
}

/**
 * Leituras dos últimos `meses` meses (o atual conta como um) para o histórico,
 * mais a última leitura de antes desse período. Ela não aparece na lista, mas
 * dá o ponto de partida: sem ela a leitura mais antiga ficaria sem "quanto
 * rodou" e o total do primeiro mês sairia menor. Também diz se há meses
 * anteriores para carregar.
 */
export function useHistoricoKm(meses: number, ativo = true) {
  return useQuery({
    enabled: ativo,
    queryKey: [...CHAVE, "historico", meses],
    queryFn: async () => {
      const hoje = new Date();
      const desde = new Date(hoje.getFullYear(), hoje.getMonth() - (meses - 1), 1);
      const supabase = criarClienteNavegador();
      const [periodo, anterior] = await Promise.all([
        supabase.from("moto_quilometragem").select("id, km, registrado_em").gte("registrado_em", desde.toISOString()).order("registrado_em", { ascending: false }),
        supabase.from("moto_quilometragem").select("id, km, registrado_em").lt("registrado_em", desde.toISOString()).order("registrado_em", { ascending: false }).limit(1),
      ]);
      const erro = periodo.error ?? anterior.error;
      if (erro) {
        if (tabelaAusente(erro)) return { leituras: [], desde, temAnteriores: false };
        throw new Error(traduzirErroBanco(erro));
      }
      const antes = anterior.data ?? [];
      return { leituras: [...(periodo.data ?? []), ...antes], desde, temAnteriores: antes.length > 0 };
    },
  });
}

/** Itens de manutenção da pessoa, na ordem dos padrões. */
export function useComponentes(ativo = true) {
  return useQuery({
    enabled: ativo,
    queryKey: [...CHAVE, "componentes"],
    queryFn: async () => {
      const { data, error } = await criarClienteNavegador().from("moto_componentes").select("*");
      if (error) {
        if (tabelaAusente(error)) return [] as Componente[];
        throw new Error(traduzirErroBanco(error));
      }
      const ordem = (tipo: string) => {
        const i = COMPONENTES_PADRAO.findIndex((c) => c.tipo === tipo);
        return i === -1 ? 99 : i;
      };
      return data.sort((a, b) => ordem(a.tipo) - ordem(b.tipo));
    },
  });
}

function useMutacaoMoto<T>(executar: (variaveis: T) => Promise<void>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: executar,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: CHAVE });
    },
  });
}

/** Grava uma leitura do odômetro. */
export function useRegistrarKm() {
  return useMutacaoMoto(async (km: number) => {
    const { error } = await criarClienteNavegador().from("moto_quilometragem").insert({ km });
    if (error) throw new Error(traduzirErroBanco(error));
  });
}

/** Corrige o valor de uma leitura do histórico (digitou errado). A data fica a mesma. */
export function useCorrigirLeitura() {
  return useMutacaoMoto(async ({ id, km }: { id: string; km: number }) => {
    const { error } = await criarClienteNavegador().from("moto_quilometragem").update({ km }).eq("id", id);
    if (error) throw new Error(traduzirErroBanco(error));
  });
}

/** Apaga uma leitura do histórico. A tela não oferece isso para a única leitura (voltaria à primeira visita). */
export function useExcluirLeitura() {
  return useMutacaoMoto(async (id: string) => {
    const { error } = await criarClienteNavegador().from("moto_quilometragem").delete().eq("id", id);
    if (error) throw new Error(traduzirErroBanco(error));
  });
}

/**
 * Primeira configuração: odômetro de agora e, por peça, quanto do intervalo já
 * foi rodado (0 = trocou agora, 1,1 = passou 10% da troca). O km da última
 * troca sai daí: km atual menos a fração do intervalo.
 */
export function useConfigurarMoto() {
  return useMutacaoMoto(async ({ km, fracoes = {} }: { km: number; fracoes?: Record<string, number> }) => {
    const supabase = criarClienteNavegador();
    const leitura = await supabase.from("moto_quilometragem").insert({ km });
    if (leitura.error) throw new Error(traduzirErroBanco(leitura.error));
    const itens = COMPONENTES_PADRAO.map(({ tipo, nome, intervalo_km }) => ({
      tipo,
      nome,
      intervalo_km,
      km_ultima_troca: Math.max(0, Math.round(km - (fracoes[tipo] ?? 0) * intervalo_km)),
    }));
    const { error } = await supabase.from("moto_componentes").upsert(itens, { onConflict: "usuario_id,tipo" });
    if (error) throw new Error(traduzirErroBanco(error));
  });
}

/**
 * Zera a Saúde da moto da pessoa: apaga as leituras do odômetro e os itens de
 * manutenção. Sem eles, a tela volta para a primeira visita (configurar do
 * zero). A RLS já limita às linhas da própria conta; o filtro por usuário é
 * para o delete nunca sair sem filtro.
 */
export function useZerarMoto() {
  return useMutacaoMoto(async () => {
    const supabase = criarClienteNavegador();
    const { data } = await supabase.auth.getClaims();
    const usuario = data?.claims.sub;
    if (!usuario) throw new Error("Sua sessão expirou. Entre de novo para continuar.");
    const itens = await supabase.from("moto_componentes").delete().eq("usuario_id", usuario);
    if (itens.error) throw new Error(traduzirErroBanco(itens.error));
    const leituras = await supabase.from("moto_quilometragem").delete().eq("usuario_id", usuario);
    if (leituras.error) throw new Error(traduzirErroBanco(leituras.error));
  });
}

export function useSalvarComponente() {
  return useMutacaoMoto(
    async ({ id, dados }: { id: string; dados: Partial<Pick<Componente, "intervalo_km" | "km_ultima_troca" | "ativo">> }) => {
      const { error } = await criarClienteNavegador().from("moto_componentes").update(dados).eq("id", id);
      if (error) throw new Error(traduzirErroBanco(error));
    },
  );
}
