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

type ReceitaSemana = {
  tipo: string;
  valor_total: number | null;
  quantidade: number;
  status_pagamento: "pago" | "pendente";
  data_hora: string;
  cliente_id?: string;
  clientes?: { nome: string } | null;
};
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

/** Soma em centavos agrupando por uma chave; devolve do maior para o menor valor. */
function agrupar<T>(lista: T[], chave: (item: T) => string, valor: (item: T) => number, quantidade: (item: T) => number = () => 1) {
  const grupos = new Map<string, { chave: string; centavos: number; quantidade: number }>();
  for (const item of lista) {
    const k = chave(item);
    const g = grupos.get(k) ?? { chave: k, centavos: 0, quantidade: 0 };
    g.centavos += Math.round(valor(item) * 100);
    g.quantidade += quantidade(item);
    grupos.set(k, g);
  }
  return [...grupos.values()].map((g) => ({ chave: g.chave, valor: g.centavos / 100, quantidade: g.quantidade })).sort((a, b) => b.valor - a.valor);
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
  // Só o que é serviço (entrega, corrida, categorias da pessoa): fixo e gorjeta são receita, mas não entram na média.
  const deEntrega = receitas.filter((r) => contaComoEntrega(r.tipo));
  const pagasDeEntrega = deEntrega.filter((r) => r.status_pagamento === "pago");
  const entregasPagas = pagasDeEntrega.reduce((s, r) => s + r.quantidade, 0);
  const centavos = (lista: ReceitaSemana[]) => lista.reduce((s, r) => s + Math.round((r.valor_total ?? 0) * 100), 0) / 100;
  const valorEntregasPagas = centavos(pagasDeEntrega);
  const valorEntregas = centavos(deEntrega);
  // Cada tipo de serviço à parte (entregas e corridas, para quem faz os dois), do mais feito para o menos.
  const tipos = [...new Set(deEntrega.map((r) => r.tipo))]
    .map((tipo) => {
      const doTipo = deEntrega.filter((r) => r.tipo === tipo);
      const pagos = doTipo.filter((r) => r.status_pagamento === "pago");
      const quantidadePaga = pagos.reduce((s, r) => s + r.quantidade, 0);
      return {
        tipo,
        quantidade: doTipo.reduce((s, r) => s + r.quantidade, 0),
        /** Valor médio de cada um, só com os pagos. */
        mediaPaga: divisao(centavos(pagos), quantidadePaga),
      };
    })
    .filter((t) => t.quantidade > 0)
    .sort((a, b) => b.quantidade - a.quantidade);
  const comAReceber = totais.pendentes > 0 ? totais.recebidos + totais.pendentes : null;

  // Destaques da receita do corre já paga (regra 1): por categoria, por dia e por cliente.
  const pagas = receitas.filter((r) => r.status_pagamento === "pago" && (r.valor_total ?? 0) > 0);
  const categorias = agrupar(pagas, (r) => r.tipo, (r) => r.valor_total ?? 0, (r) => r.quantidade).map((g) => ({
    tipo: g.chave,
    valor: g.valor,
    quantidade: g.quantidade,
  }));
  const porDia = agrupar(pagas, (r) => String(diaDaSemana(r.data_hora, inicio)), (r) => r.valor_total ?? 0).filter((g) => {
    const i = Number(g.chave);
    return i >= 0 && i < 7;
  });
  // Melhor dia só faz sentido com mais de um dia; empate fica com o primeiro da semana.
  const melhor = porDia.length > 1 ? porDia.filter((g) => g.valor === porDia[0].valor).sort((a, b) => Number(a.chave) - Number(b.chave))[0] : null;
  const porCliente = agrupar(pagas, (r) => r.cliente_id ?? r.clientes?.nome ?? "", (r) => r.valor_total ?? 0).filter((g) => g.chave);
  // Cliente que mais rendeu só com mais de um cliente (quem trabalha para um só já sabe).
  const topo = porCliente.length > 1 ? porCliente[0] : null;
  const nomeDoTopo = topo ? (pagas.find((r) => (r.cliente_id ?? r.clientes?.nome) === topo.chave)?.clientes?.nome ?? null) : null;

  return {
    vazia: receitas.length + despesas.length + entradas.length === 0,
    dias,
    semLancamento: dias.flatMap((d, i) => (d.receita || d.despesa ? [] : [i])),
    receita: receitas.length + entradas.length ? { total: totais.recebidosTotal, corre: totais.recebidos, pessoal: totais.entradas, categorias } : null,
    melhorDia: melhor ? { dia: Number(melhor.chave), valor: melhor.valor } : null,
    clienteDestaque:
      topo && nomeDoTopo ? { nome: nomeDoTopo, valor: topo.valor, parte: totais.recebidos > 0 ? Math.round((topo.valor / totais.recebidos) * 100) : 0 } : null,
    despesa: despesas.length ? { total: totais.despesas, corre: totais.despesasCorre, pessoal: totais.despesasPessoais } : null,
    sobrou: totais.saldo,
    pendentes: totais.pendentes > 0 ? totais.pendentes : null,
    servicos:
      totais.entregas > 0
        ? {
            total: totais.entregas,
            tipos,
            aReceber: totais.entregas - entregasPagas,
            diasTrabalhados,
            porDia: divisao(totais.entregas, diasTrabalhados),
            /** Valor dos serviços pagos dividido por eles. */
            ganhoPorServico: divisao(valorEntregasPagas, entregasPagas),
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
