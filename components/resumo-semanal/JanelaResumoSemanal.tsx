"use client";

import { useEffect, useRef, useState } from "react";
import { PainelLancamento } from "@/components/lancamentos/PainelLancamento";
import { Botao } from "@/components/ui/Botao";
import { useResumoSemanal } from "@/hooks/useResumoSemanal";
import { usePreferencia } from "@/hooks/usePreferencia";
import { dataHoraParaCampos } from "@/lib/data";
import { formatarMoeda } from "@/lib/formatar";
import { formatarKm } from "@/lib/moto";
import { chaveDaSemana, type ResumoDaSemana } from "@/lib/resumo-semanal";

const DIAS = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

/** Preferência do aviso de segunda no Início (o resumo continua no extrato). */
export const PREFERENCIA_AVISO = "resumo-semanal:aviso";
export const preferenciaVisto = (inicio: Date) => `resumo-semanal:visto:${chaveDaSemana(inicio)}`;

/** "7 a 13 de dezembro" ou, quando vira o mês, "30 nov a 6 dez" (cabe numa linha). */
function nomeDaSemana(inicio: Date, fim: Date) {
  const domingo = new Date(fim.getTime() - 1);
  const mesmoMes = inicio.getMonth() === domingo.getMonth();
  return mesmoMes
    ? `${inicio.getDate()} a ${domingo.getDate()} de ${MESES[domingo.getMonth()]}`
    : `${inicio.getDate()} ${MESES[inicio.getMonth()].slice(0, 3)} a ${domingo.getDate()} ${MESES[domingo.getMonth()].slice(0, 3)}`;
}

/** Número que conta até o valor quando aparece (sem animação para quem pediu menos movimento). */
function useContagem(valor: number, atraso: number) {
  const [atual, setAtual] = useState(0);
  // A janela só existe no navegador, então dá para ler a preferência direto.
  const reduzido = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  useEffect(() => {
    if (reduzido) return;
    let quadro = 0;
    const comeco = performance.now() + atraso;
    const passo = (agora: number) => {
      const t = Math.min(1, Math.max(0, (agora - comeco) / 700));
      setAtual(valor * (1 - (1 - t) ** 3));
      if (t < 1) quadro = requestAnimationFrame(passo);
    };
    quadro = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(quadro);
  }, [valor, atraso, reduzido]);
  return reduzido ? valor : atual;
}

function Numero({ valor, formato, atraso }: { valor: number; formato: (n: number) => string; atraso: number }) {
  const atual = useContagem(valor, atraso);
  return <span aria-label={formato(valor)}>{formato(atual)}</span>;
}

const moeda = (n: number) => formatarMoeda(Math.round(n * 100) / 100);
const inteiro = (n: number) => Math.round(n).toLocaleString("pt-BR");
const km = (n: number) => formatarKm(n);

/** Os 7 dias com uma marca de receita e outra de despesa; tocar num dia abre o lançamento nele. */
function FaixaDias({ resumo, inicio, aoEscolherDia }: { resumo: ResumoDaSemana; inicio: Date; aoEscolherDia?: (dia: string) => void }) {
  return (
    <div className="grid grid-cols-7 gap-1">
      {resumo.dias.map((dia, i) => {
        const data = new Date(inicio.getFullYear(), inicio.getMonth(), inicio.getDate() + i);
        const vazio = !dia.receita && !dia.despesa;
        const conteudo = (
          <>
            <span className={`text-[11px] ${vazio ? "font-bold text-pendente" : "text-cinza-escuro"}`}>{DIAS[i]}</span>
            <span className="flex gap-1" aria-hidden>
              <span className={`size-2 rounded-full ${dia.receita ? "bg-positivo" : "border border-cinza-claro"}`} />
              <span className={`size-2 rounded-full ${dia.despesa ? "bg-negativo" : "border border-cinza-claro"}`} />
            </span>
          </>
        );
        const rotulo = `${DIAS[i]}: ${dia.receita ? "tem receita" : "sem receita"}, ${dia.despesa ? "tem despesa" : "sem despesa"}`;
        return aoEscolherDia ? (
          <button
            key={i}
            type="button"
            aria-label={`${rotulo}. Lançar neste dia`}
            onClick={() => aoEscolherDia(dataHoraParaCampos(data).data)}
            className="flex flex-col items-center gap-1.5 rounded-[10px] py-2 active:bg-cinza-fundo"
          >
            {conteudo}
          </button>
        ) : (
          <span key={i} aria-label={rotulo} className="flex flex-col items-center gap-1.5 py-1">
            {conteudo}
          </span>
        );
      })}
    </div>
  );
}

function Legenda() {
  return (
    <p className="flex justify-center gap-4 text-[11px] text-cinza-escuro">
      <span className="flex items-center gap-1">
        <span className="size-2 rounded-full bg-positivo" /> receita
      </span>
      <span className="flex items-center gap-1">
        <span className="size-2 rounded-full bg-negativo" /> despesa
      </span>
    </p>
  );
}

/** Um bloco do resumo: rótulo, número grande e linhas de detalhe. Sobe na vez dele. */
function Bloco({ ordem, rotulo, children }: { ordem: number; rotulo: string; children: React.ReactNode }) {
  return (
    <section className="surgir flex flex-col gap-1 rounded-[14px] border border-black/8 bg-white px-4 py-3 shadow-cartao" style={{ animationDelay: `${ordem * 140}ms` }}>
      <h3 className="text-[11px] font-semibold tracking-[0.66px] text-cinza">{rotulo}</h3>
      {children}
    </section>
  );
}

function Detalhe({ rotulo, valor }: { rotulo: string; valor: React.ReactNode }) {
  return (
    <span className="flex items-baseline justify-between gap-2 text-[12px] text-cinza-escuro">
      <span>{rotulo}</span>
      <span className="font-semibold text-current">{valor}</span>
    </span>
  );
}

function Blocos({ resumo }: { resumo: ResumoDaSemana }) {
  const blocos: React.ReactNode[] = [];
  const atraso = () => blocos.length * 140 + 150;

  if (resumo.receita) {
    blocos.push(
      <Bloco key="receita" ordem={blocos.length} rotulo="RECEITA">
        <span className="text-2xl font-extrabold text-positivo">
          <Numero valor={resumo.receita.total} formato={moeda} atraso={atraso()} />
        </span>
        <Detalhe rotulo="Do corre" valor={moeda(resumo.receita.corre)} />
        {resumo.receita.pessoal > 0 && <Detalhe rotulo="Pessoal" valor={moeda(resumo.receita.pessoal)} />}
        {resumo.pendentes != null && <Detalhe rotulo="A receber (fora da conta)" valor={moeda(resumo.pendentes)} />}
      </Bloco>,
    );
  }
  if (resumo.despesa) {
    blocos.push(
      <Bloco key="despesa" ordem={blocos.length} rotulo="DESPESA">
        <span className="text-2xl font-extrabold text-negativo">
          <Numero valor={resumo.despesa.total} formato={moeda} atraso={atraso()} />
        </span>
        <Detalhe rotulo="Do corre" valor={moeda(resumo.despesa.corre)} />
        {resumo.despesa.pessoal > 0 && <Detalhe rotulo="Pessoal" valor={moeda(resumo.despesa.pessoal)} />}
      </Bloco>,
    );
  }
  if (resumo.receita && resumo.despesa) {
    blocos.push(
      <Bloco key="sobrou" ordem={blocos.length} rotulo="SOBROU NA SEMANA">
        <span className={`text-2xl font-extrabold ${resumo.sobrou < 0 ? "text-negativo" : ""}`}>
          <Numero valor={resumo.sobrou} formato={moeda} atraso={atraso()} />
        </span>
      </Bloco>,
    );
  }
  if (resumo.entregas) {
    const e = resumo.entregas;
    blocos.push(
      <Bloco key="entregas" ordem={blocos.length} rotulo="ENTREGAS">
        <span className="text-2xl font-extrabold">
          <Numero valor={e.total} formato={inteiro} atraso={atraso()} />
        </span>
        <Detalhe rotulo={`Por dia trabalhado (${e.diasTrabalhados} ${e.diasTrabalhados === 1 ? "dia" : "dias"})`} valor={e.porDia?.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} />
        {e.ganhoPorEntrega != null && e.ganhoPorEntrega > 0 && <Detalhe rotulo="Receita por entrega" valor={moeda(e.ganhoPorEntrega)} />}
      </Bloco>,
    );
  }
  if (resumo.km) {
    const k = resumo.km;
    blocos.push(
      <Bloco key="km" ordem={blocos.length} rotulo="QUILOMETRAGEM">
        <span className="text-2xl font-extrabold">
          <Numero valor={k.total} formato={km} atraso={atraso()} />
        </span>
        {k.ate && <span className="text-[11px] text-cinza-escuro">Até {DIAS[(k.ate.getDay() + 6) % 7].toLowerCase()}, {dataHoraParaCampos(k.ate).data.split("-").reverse().slice(0, 2).join("/")} (última atualização)</span>}
        {k.ganhoPorKm != null && k.ganhoPorKm > 0 && <Detalhe rotulo="Receita por km" valor={moeda(k.ganhoPorKm)} />}
      </Bloco>,
    );
  }
  if (resumo.combustivel) {
    const c = resumo.combustivel;
    blocos.push(
      <Bloco key="combustivel" ordem={blocos.length} rotulo="COMBUSTÍVEL">
        <span className="text-2xl font-extrabold">
          <Numero valor={c.total} formato={moeda} atraso={atraso()} />
        </span>
        {c.custoPorKm != null && <Detalhe rotulo="Custo por km" valor={moeda(c.custoPorKm)} />}
        {c.receitaPorReal != null && c.receitaPorReal > 0 && <Detalhe rotulo="Receita para cada R$ 1 de combustível" valor={moeda(c.receitaPorReal)} />}
      </Bloco>,
    );
  }
  return <>{blocos}</>;
}

/** O que daria para ver a mais: só a primeira dica que valer, para não virar sermão. */
function dica(resumo: ResumoDaSemana) {
  if (!resumo.km) return "Atualize a quilometragem toda semana para ver quanto você roda e quanto ganha por km.";
  if (!resumo.combustivel) return "Lance o combustível como despesa para ver o custo por km rodado.";
  return null;
}

/**
 * Resumo da semana (Pro), em janela por cima do app. Se algum dia ficou sem
 * lançamento, abre antes a conferência: os 7 dias com o que foi lançado em
 * cada um, sem dizer o que "falta" (folga é escolha de cada um). Tocar num dia
 * abre o lançamento nele; "Ver resumo" segue assim mesmo.
 */
export function JanelaResumoSemanal({ aoFechar }: { aoFechar: () => void }) {
  const [voltar, setVoltar] = useState(1);
  const { inicio, fim, resumo, carregando, erro } = useResumoSemanal(voltar);
  const [conferido, setConferido] = useState(false);
  const [diaParaLancar, setDiaParaLancar] = useState<string | null>(null);
  const [aviso, setAviso] = usePreferencia(PREFERENCIA_AVISO, true);
  const [, marcarVisto] = usePreferencia(preferenciaVisto(inicio), false);
  const fechar = useRef<HTMLButtonElement>(null);

  const conferencia = Boolean(resumo && !resumo.vazia && resumo.semLancamento.length && !conferido);

  useEffect(() => {
    fechar.current?.focus();
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && aoFechar();
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [aoFechar]);

  // Viu o resumo da semana passada: o cartão do Início some.
  useEffect(() => {
    if (resumo && !conferencia && voltar === 1) marcarVisto(true);
  }, [resumo, conferencia, voltar, marcarVisto]);

  const mudarSemana = (passo: number) => {
    setVoltar((v) => Math.max(1, v + passo));
    setConferido(false);
  };

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 backdrop-blur-[2px] sm:px-6">
      <div role="dialog" aria-modal aria-labelledby="resumo-semana-titulo" className="flex h-full w-full flex-col overflow-hidden bg-fundo sm:h-auto sm:max-h-[90dvh] sm:max-w-[420px] sm:rounded-[18px]">
        <header className="flex flex-col gap-1 bg-marinho px-4 pt-[calc(env(safe-area-inset-top)+14px)] pb-4 text-white sm:pt-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold tracking-[0.66px] text-dourado">SUA SEMANA</span>
            <button ref={fechar} type="button" onClick={aoFechar} aria-label="Fechar o resumo" className="-mr-1 grid size-9 place-items-center rounded-full active:bg-white/10">
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
          </div>
          <div className="flex items-center justify-between gap-2">
            <button type="button" onClick={() => mudarSemana(1)} aria-label="Semana anterior" className="grid size-9 place-items-center rounded-full active:bg-white/10">
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="m15 6-6 6 6 6" />
              </svg>
            </button>
            <h2 id="resumo-semana-titulo" className="text-center text-lg font-extrabold">
              {nomeDaSemana(inicio, fim)}
            </h2>
            <button
              type="button"
              onClick={() => mudarSemana(-1)}
              disabled={voltar === 1}
              aria-label="Semana seguinte"
              className="grid size-9 place-items-center rounded-full active:bg-white/10 disabled:opacity-30"
            >
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="m9 6 6 6-6 6" />
              </svg>
            </button>
          </div>
        </header>

        <div className="flex flex-1 flex-col gap-3 overflow-y-auto px-4 pt-4 pb-[calc(env(safe-area-inset-bottom)+16px)]">
          {erro ? (
            <p className="text-center text-[13px] text-negativo">{erro.message}</p>
          ) : carregando || !resumo ? (
            <p className="py-10 text-center text-[13px] text-cinza-escuro">Carregando...</p>
          ) : resumo.vazia ? (
            <p className="py-10 text-center text-[13px] text-cinza-escuro">Nada lançado nesta semana.</p>
          ) : conferencia ? (
            <div className="surgir flex flex-col gap-4 py-2">
              <div className="flex flex-col gap-1 text-center">
                <h3 className="text-base font-extrabold">Antes de ver, confira a semana</h3>
                <p className="text-[13px] text-cinza-escuro">
                  Sem lançamentos em: <b>{resumo.semLancamento.map((i) => DIAS[i]).join(", ")}</b>.
                </p>
              </div>
              <div className="rounded-[14px] border border-black/8 bg-white px-2 py-2 shadow-cartao">
                <FaixaDias resumo={resumo} inicio={inicio} aoEscolherDia={setDiaParaLancar} />
              </div>
              <Legenda />
              <p className="text-center text-[12px] text-cinza-escuro">Se faltou algo, toque no dia para lançar. Se foi folga, é só seguir.</p>
              <Botao type="button" onClick={() => setConferido(true)}>
                Ver resumo
              </Botao>
            </div>
          ) : (
            <>
              <div className="surgir rounded-[14px] border border-black/8 bg-white px-2 py-1.5 shadow-cartao">
                <FaixaDias resumo={resumo} inicio={inicio} />
              </div>
              <Blocos resumo={resumo} />
              {dica(resumo) && <p className="px-2 text-center text-[11px] text-cinza-escuro">{dica(resumo)}</p>}
            </>
          )}

          <label className="mt-auto flex items-center justify-center gap-2 pt-2 text-[12px] text-cinza-escuro">
            <input type="checkbox" checked={aviso} onChange={(e) => setAviso(e.target.checked)} className="size-4 accent-dourado" />
            Avisar no Início quando o resumo da semana estiver pronto
          </label>
        </div>
      </div>

      {diaParaLancar && <PainelLancamento dia={diaParaLancar} aoFechar={() => setDiaParaLancar(null)} />}
    </div>
  );
}
