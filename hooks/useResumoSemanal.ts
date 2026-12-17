"use client";

import { useMovimentacoes } from "./useMovimentacoes";
import { useQuilometragem } from "./useMoto";
import { dataHoraParaCampos } from "@/lib/data";
import { resumirSemana, semanaFechada } from "@/lib/resumo-semanal";

/**
 * Resumo da semana fechada `voltar` semanas atrás (1 = a passada), com todas as
 * carteiras. Usa a mesma busca do Resumo (cache compartilhado), então qualquer
 * lançamento novo já atualiza os números.
 */
export function useResumoSemanal(voltar: number, ativo = true) {
  const { inicio, fim } = semanaFechada(voltar);
  const movimentacoes = useMovimentacoes(
    { tipo: "personalizado", de: dataHoraParaCampos(inicio).data, ate: dataHoraParaCampos(new Date(fim.getTime() - 1)).data },
    ativo,
  );
  const km = useQuilometragem(ativo);
  const dados = movimentacoes.data;
  const resumo = dados
    ? resumirSemana({ ...dados, leituras: km.data?.leituras ?? [], inicio, fim })
    : null;
  return {
    inicio,
    fim,
    resumo,
    carregando: ativo && (movimentacoes.isPending || km.isPending),
    erro: movimentacoes.error,
    tentarDeNovo: () => {
      void movimentacoes.refetch();
      void km.refetch();
    },
  };
}
