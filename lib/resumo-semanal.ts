/**
 * Resumo da semana (Pro): números rápidos da semana fechada, de segunda a
 * domingo (regra 10). Nada é guardado: é calculado na hora com os lançamentos
 * de agora, então quem lança o que faltou e abre de novo vê tudo certo.
 *
 * Cada bloco só existe quando há dados para ele (null nos outros casos): quem
 * lança mais vê mais, e o resumo nunca mostra zero inventado nem divide por zero.
 */
import { contaComoEntrega } from "./categorias-padrao.ts";
import { intervaloDoPeriodo } from "./periodo.ts";
import { coberturaDoOdometro, rodadoEntre, type Leitura } from "./quilometragem.ts";
import { calcularTotais } from "./totais.ts";

type ReceitaSemana = { tipo: string; valor_total: number | null; quantidade: number; status_pagamento: "pago" | "pendente"; data_hora: string };
type DespesaSemana = { tipo: string; valor_total: number | null; do_corre?: boolean; data_hora: string };
type EntradaSemana = { valor: number; data_hora: string };

/** Categoria de despesa usada nas contas de combustível. */
export const CATEGORIA_COMBUSTIVEL = "Combustível";

const DIA_MS = 24 * 60 * 60 * 1000;

/** Semana fechada `voltar` semanas atrás (1 = a semana passada), de segunda 00h a segunda 00h. */
export function semanaFechada(voltar = 1, agora = new Date()) {
  const { inicio } = intervaloDoPeriodo({ tipo: "semana" }, agora);
  const segunda = new Date(inicio.getFullYear(), inicio.getMonth(), inicio.getDate() - 7 * voltar);
  return { inicio: segunda, fim: new Date(segunda.getFullYear(), segunda.getMonth(), segunda.getDate() + 7) };
}

/** "2026-12-07": identifica a semana (a data da segunda) para lembrar se o resumo já foi visto. */
export function chaveDaSemana(inicio: Date) {
  return `${inicio.getFullYear()}-${String(inicio.getMonth() + 1).padStart(2, "0")}-${String(inicio.getDate()).padStart(2, "0")}`;
}

/** Índice do dia na semana (0 = segunda) de uma data dentro dela. */
function diaDaSemana(iso: string, inicio: Date) {
  const d = new Date(iso);
  const meiaNoite = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  return Math.round((meiaNoite.getTime() - inicio.getTime()) / DIA_MS);
}

/** Para cada dia (segunda a domingo): se teve receita (ou outra entrada) e se teve despesa. */
export function diasLancados(receitas: { data_hora: string }[], despesas: { data_hora: string }[], entradas: { data_hora: string }[], inicio: Date) {
  const dias = Array.from({ length: 7 }, () => ({ receita: false, despesa: false }));
  for (const r of [...receitas, ...entradas]) {
    const i = diaDaSemana(r.data_hora, inicio);
    if (dias[i]) dias[i].receita = true;
  }
  for (const d of despesas) {
    const i = diaDaSemana(d.data_hora, inicio);
    if (dias[i]) dias[i].despesa = true;
  }
  return dias;
}

const divisao = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) / 100 : null);

export function resumirSemana(dados: {
  receitas: ReceitaSemana[];
  despesas: DespesaSemana[];
  entradas: EntradaSemana[];
  leituras: Leitura[];
  inicio: Date;
  fim: Date;
}) {
  const { receitas, despesas, entradas, leituras, inicio, fim } = dados;
  const totais = calcularTotais(receitas, despesas, entradas);
  const dias = diasLancados(receitas, despesas, entradas, inicio);
  // Dia trabalhado: teve alguma receita do corre (paga ou não).
  const diasTrabalhados = new Set(receitas.map((r) => diaDaSemana(r.data_hora, inicio))).size;
  const combustivel = despesas.filter((d) => d.tipo === CATEGORIA_COMBUSTIVEL).reduce((s, d) => s + Math.round((d.valor_total ?? 0) * 100), 0) / 100;
  const cobertura = coberturaDoOdometro(leituras, inicio, fim);
  const km = cobertura.medido ? rodadoEntre(leituras, inicio, fim) : null;
  const kmValido = km != null && km > 0 ? km : null;
  // Médias "pagas" usam só o que já entrou; com pendentes, vem também a conta com o que falta receber.
  // Só o que é entrega: o fixo do estabelecimento é receita, mas não entra na média por entrega.
  const deEntrega = receitas.filter((r) => contaComoEntrega(r.tipo));
  const pagasDeEntrega = deEntrega.filter((r) => r.status_pagamento === "pago");
  const entregasPagas = pagasDeEntrega.reduce((s, r) => s + r.quantidade, 0);
  const centavos = (lista: ReceitaSemana[]) => lista.reduce((s, r) => s + Math.round((r.valor_total ?? 0) * 100), 0) / 100;
  const valorEntregasPagas = centavos(pagasDeEntrega);
  const valorEntregas = centavos(deEntrega);
  const comAReceber = totais.pendentes > 0 ? totais.recebidos + totais.pendentes : null;

  return {
    vazia: receitas.length + despesas.length + entradas.length === 0,
    dias,
    semLancamento: dias.flatMap((d, i) => (d.receita || d.despesa ? [] : [i])),
    receita: receitas.length + entradas.length ? { total: totais.recebidosTotal, corre: totais.recebidos, pessoal: totais.entradas } : null,
    despesa: despesas.length ? { total: totais.despesas, corre: totais.despesasCorre, pessoal: totais.despesasPessoais } : null,
    sobrou: totais.saldo,
    pendentes: totais.pendentes > 0 ? totais.pendentes : null,
    entregas:
      totais.entregas > 0
        ? {
            total: totais.entregas,
            aReceber: totais.entregas - entregasPagas,
            diasTrabalhados,
            porDia: divisao(totais.entregas, diasTrabalhados),
            /** Valor das entregas pagas dividido por elas. */
            ganhoPorEntrega: divisao(valorEntregasPagas, entregasPagas),
            /** Valor de todas as entregas, pagas e a receber, dividido por todas (só quando há entrega a receber). */
            ganhoComAReceber: entregasPagas < totais.entregas ? divisao(valorEntregas, totais.entregas) : null,
          }
        : null,
    km:
      kmValido != null
        ? {
            total: kmValido,
            ate: cobertura.ate,
            ganhoPorKm: divisao(totais.recebidos, kmValido),
            ganhoComAReceber: comAReceber != null ? divisao(comAReceber, kmValido) : null,
          }
        : null,
    combustivel:
      combustivel > 0
        ? {
            total: combustivel,
            custoPorKm: kmValido ? divisao(combustivel, kmValido) : null,
            receitaPorReal: divisao(totais.recebidos, combustivel),
            receitaComAReceber: comAReceber != null ? divisao(comAReceber, combustivel) : null,
          }
        : null,
  };
}

export type ResumoDaSemana = ReturnType<typeof resumirSemana>;
