"use client";

import { BotaoResumoSemanal } from "@/components/resumo-semanal/CartaoResumoSemanal";
import Image from "next/image";
import { useState } from "react";
import { CartaoSaldo } from "./CartaoSaldo";
import { BuscaResumo } from "./BuscaResumo";
import { ListaMovimentacoes } from "./ListaMovimentacoes";
import { PainelFiltros } from "./PainelFiltros";
import { BotaoCarteira } from "@/components/carteiras/BotaoCarteira";
import { SeletorPeriodoAmplo } from "@/components/ui/SeletorPeriodoAmplo";
import { useSaldosCarteiras, useTransferenciasDoPeriodo } from "@/hooks/useCarteiras";
import { useCarteiraEmFoco } from "@/hooks/useCarteiraEmFoco";
import { useClientes } from "@/hooks/useClientes";
import { useOrdemPeriodos } from "@/hooks/useOrdemPeriodos";
import { useEstadoDaTela } from "@/hooks/useEstadoDaTela";
import { useMovimentacoes, usePendentes } from "@/hooks/useMovimentacoes";
import {
  FILTROS_VAZIOS,
  montarExtrato,
  quantidadeFiltrosAtivos,
  temFiltro,
  type FiltroRapido,
  type Filtros,
} from "@/lib/filtros";
import { ehDasCarteiras, nomesCarteiras } from "@/lib/carteiras";
import { Valor } from "@/components/ui/Valor";
import { formatarMoeda } from "@/lib/formatar";
import { intervaloDoPeriodo, nomeDoPeriodo, type FiltroPeriodo } from "@/lib/periodo";
import { calcularTotais } from "@/lib/totais";

const RAPIDOS: { valor: FiltroRapido; rotulo: string }[] = [
  { valor: "todos", rotulo: "Todos" },
  { valor: "receitas", rotulo: "Receitas" },
  { valor: "despesas", rotulo: "Despesas" },
  { valor: "pendentes", rotulo: "Pendentes" },
];

/** Extrato: saldo do período, filtros rápidos, painel de filtros e lista de movimentações. */
export function TelaResumo({ dia }: { dia?: string }) {
  // Vindo do calendário da Home (?dia=), vale o dia clicado e o período salvo fica intacto.
  const [ordem] = useOrdemPeriodos();
  const [periodoSalvo, setPeriodoSalvo] = useEstadoDaTela<FiltroPeriodo>("resumo:periodo", { tipo: ordem[0] });
  const [periodoDoDia, setPeriodoDoDia] = useState<FiltroPeriodo | null>(
    dia ? { tipo: "personalizado", de: dia, ate: dia } : null,
  );
  const periodo = periodoDoDia ?? periodoSalvo;
  const setPeriodo = dia ? setPeriodoDoDia : setPeriodoSalvo;
  const [rapido, setRapido] = useEstadoDaTela<FiltroRapido>("resumo:rapido", "todos");
  const [filtros, setFiltros] = useEstadoDaTela<Filtros>("resumo:filtros", FILTROS_VAZIOS);
  const [painelAberto, setPainelAberto] = useState(false);

  const movimentacoes = useMovimentacoes(periodo);
  // "Pendentes" mostra tudo o que falta receber, de qualquer data, não só do período.
  const pendentesTodos = usePendentes();

  // Carteira em foco (botão no topo): o extrato mostra só o que passou por ela.
  const emFoco = useCarteiraEmFoco();
  const filtro = emFoco.filtro;
  const daqui = (id: string | null) => !filtro || ehDasCarteiras(id, filtro, emFoco.principalId);
  const { inicio, fim } = intervaloDoPeriodo(periodo);
  const { data: transferencias } = useTransferenciasDoPeriodo(inicio, fim, Boolean(filtro));
  const { data: saldos } = useSaldosCarteiras(Boolean(filtro));
  const somaHoje = filtro && saldos ? emFoco.escolhidas.reduce((total, c) => total + (saldos.get(c.id) ?? 0), 0) : null;
  const dados = movimentacoes.data && {
    receitas: movimentacoes.data.receitas.filter((r) => daqui(r.carteira_id)),
    despesas: movimentacoes.data.despesas.filter((d) => daqui(d.carteira_id)),
    entradas: movimentacoes.data.entradas.filter((e) => daqui(e.carteira_id)),
  };
  const pendentes = { ...pendentesTodos, data: pendentesTodos.data?.filter((r) => daqui(r.carteira_id)) };
  const consulta = rapido === "pendentes" ? pendentes : movimentacoes;

  const totais = dados ? calcularTotais(dados.receitas, dados.despesas, dados.entradas) : null;
  const lista =
    rapido === "pendentes"
      ? (pendentes.data ?? []).map((dados) => ({ tipo: "receita" as const, dados }))
      : movimentacoes.data
        ? montarExtrato(dados!.receitas, dados!.despesas, rapido, filtros, dados!.entradas)
        : [];
  const aReceber = (pendentes.data ?? []).reduce((soma, r) => soma + Math.round((r.valor_total ?? 0) * 100), 0);
  const filtrosAtivos = quantidadeFiltrosAtivos(filtros);
  // Com filtro (ex.: só o iFood, vindo do ranking dos Relatórios), o cartão soma só o que está na lista.
  const { data: clientes } = useClientes();
  const filtrado = rapido !== "pendentes" && temFiltro(filtros) && Boolean(dados);
  const totaisFiltro = filtrado
    ? calcularTotais(
        lista.flatMap((m) => (m.tipo === "receita" ? [m.dados] : [])),
        lista.flatMap((m) => (m.tipo === "despesa" ? [m.dados] : [])),
        lista.flatMap((m) => (m.tipo === "entrada" ? [m.dados] : [])),
      )
    : null;
  const nomeCliente = filtros.clienteId ? clientes?.find((c) => c.id === filtros.clienteId)?.nome : undefined;

  return (
    <main className="flex flex-col gap-3.5 px-[17px] pt-[calc(env(safe-area-inset-top)+12px)] lg:grid lg:grid-cols-[380px_minmax(0,1fr)] lg:items-start lg:gap-8 lg:px-0 lg:pt-2">
      <div className="flex flex-col gap-3.5 lg:sticky lg:top-6">
      <header className="flex items-center justify-between">
        <h1 className="text-[22px] font-extrabold lg:text-3xl">Resumo</h1>
        <div className="flex items-center gap-2">
        <BotaoResumoSemanal />
        <BotaoCarteira variante="tela" />
        <button
          type="button"
          onClick={() => setPainelAberto(true)}
          aria-label={filtrosAtivos ? `Filtros (${filtrosAtivos} ativos)` : "Filtros"}
          className="relative p-1"
        >
          <Image src="/icones/filtro.svg" alt="" width={22} height={22} />
          {filtrosAtivos > 0 && (
            <span className="absolute -top-0.5 -right-0.5 grid size-4 place-items-center rounded-full bg-dourado text-[9px] font-bold">
              {filtrosAtivos}
            </span>
          )}
        </button>
        </div>
      </header>

      <SeletorPeriodoAmplo valor={periodo} aoMudar={setPeriodo} />
      <CartaoSaldo
        nomePeriodo={nomeDoPeriodo(periodo)}
        totais={totais}
        filtro={
          totaisFiltro
            ? // Recebido inclui as outras entradas que passaram no filtro (ex.: só "Bolsa").
              { titulo: nomeCliente ?? "Com os filtros", ...totaisFiltro, recebidos: totaisFiltro.recebidosTotal }
            : undefined
        }
      />
      {/* Mesma leitura de "Todas as carteiras", só com o que passou por ela. */}
      {filtro && (
        <p className="-mt-1.5 text-[11px] leading-snug text-cinza-escuro">
          Mostrando só <b className="text-marinho">{nomesCarteiras(emFoco.escolhidas.map((c) => c.nome))}</b>
          {somaHoje !== null && (
            <>
              , {filtro.length > 1 ? "que somam" : "que tem"} <Valor texto={formatarMoeda(somaHoje)} /> hoje
            </>
          )}
          {transferencias?.length ? ". Transferências entre carteiras ficam na tela Carteiras." : "."}
        </p>
      )}

      <div role="radiogroup" aria-label="Mostrar" className="-mx-[17px] flex gap-2 overflow-x-auto px-[17px] lg:mx-0 lg:flex-wrap lg:px-0">
        {RAPIDOS.map(({ valor, rotulo }) => {
          const ativo = valor === rapido;
          return (
            <button
              key={valor}
              type="button"
              role="radio"
              aria-checked={ativo}
              onClick={() => setRapido(valor)}
              className={`shrink-0 rounded-full border px-4 py-[7px] text-xs ${
                ativo ? "border-marinho bg-marinho font-semibold text-white" : "border-cinza-claro bg-white font-medium"
              }`}
            >
              {rotulo}
            </button>
          );
        })}
      </div>

      {rapido !== "pendentes" && <BuscaResumo filtros={filtros} aoMudar={setFiltros} />}

      </div>

      <div className="flex flex-col gap-3.5 lg:pt-1">
      <div className="flex items-center justify-between text-[11px] font-semibold tracking-[0.66px]">
        <h2 className="text-cinza">{rapido === "pendentes" ? "A RECEBER" : "MOVIMENTAÇÕES"}</h2>
        {rapido === "pendentes" && pendentes.data && (
          <span className="text-xs tracking-normal">{formatarMoeda(aReceber / 100)}</span>
        )}
        {rapido !== "pendentes" && temFiltro(filtros) && (
          <button type="button" onClick={() => setFiltros(FILTROS_VAZIOS)} className="text-xs tracking-normal">
            Limpar filtros
          </button>
        )}
      </div>

      {consulta.isPending && <p className="py-6 text-center text-[13px] text-cinza-escuro">Carregando...</p>}
      {consulta.isError && <p className="py-6 text-center text-[13px] text-negativo">{consulta.error.message}</p>}
      {consulta.data && lista.length === 0 && (
        <p className="rounded-[14px] border border-cinza-claro bg-white py-8 text-center text-[13px] text-cinza-escuro">
          {rapido === "pendentes"
            ? "Nada a receber. Tudo pago!"
            : filtrado
              ? "Nada encontrado com esses filtros neste período."
              : "Nenhuma movimentação neste período."}
        </p>
      )}
      {lista.length > 0 && <ListaMovimentacoes movimentacoes={lista} />}
      </div>

      {painelAberto && (
        <PainelFiltros filtros={filtros} aoAplicar={setFiltros} aoFechar={() => setPainelAberto(false)} />
      )}
    </main>
  );
}
