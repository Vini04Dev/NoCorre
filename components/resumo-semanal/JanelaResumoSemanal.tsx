"use client";

import { useEffect, useRef, useState } from "react";
import { PainelLancamento } from "@/components/lancamentos/PainelLancamento";
import { Neve, PiscaPisca } from "@/components/tema/Enfeites";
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

type ItemDoResumo = {
  chave: string;
  rotulo: string;
  valor: number;
  formato: (n: number) => string;
  cor?: string;
  detalhes: { rotulo: string; valor: string }[];
  nota?: string;
};

/** Os blocos do resumo, na ordem da retrospectiva. Cada um só entra quando há dados para ele. */
function itensDoResumo(resumo: ResumoDaSemana): ItemDoResumo[] {
  const itens: ItemDoResumo[] = [];
  const { receita, despesa, entregas: e, km: k, combustivel: c } = resumo;
  if (receita) {
    itens.push({
      chave: "receita",
      rotulo: "RECEITA",
      valor: receita.total,
      formato: moeda,
      cor: "text-positivo",
      detalhes: [
        { rotulo: "Do corre", valor: moeda(receita.corre) },
        ...(receita.pessoal > 0 ? [{ rotulo: "Pessoal", valor: moeda(receita.pessoal) }] : []),
        ...(resumo.pendentes != null ? [{ rotulo: "A receber (fora da conta)", valor: moeda(resumo.pendentes) }] : []),
      ],
    });
  }
  if (despesa) {
    itens.push({
      chave: "despesa",
      rotulo: "DESPESA",
      valor: despesa.total,
      formato: moeda,
      cor: "text-negativo",
      detalhes: [
        { rotulo: "Do corre", valor: moeda(despesa.corre) },
        ...(despesa.pessoal > 0 ? [{ rotulo: "Pessoal", valor: moeda(despesa.pessoal) }] : []),
      ],
    });
  }
  if (receita && despesa) {
    itens.push({ chave: "sobrou", rotulo: "SOBROU NA SEMANA", valor: resumo.sobrou, formato: moeda, cor: resumo.sobrou < 0 ? "text-negativo" : undefined, detalhes: [] });
  }
  if (e) {
    itens.push({
      chave: "entregas",
      rotulo: "ENTREGAS",
      valor: e.total,
      formato: inteiro,
      detalhes: [
        { rotulo: `Por dia trabalhado (${e.diasTrabalhados} ${e.diasTrabalhados === 1 ? "dia" : "dias"})`, valor: e.porDia?.toLocaleString("pt-BR", { maximumFractionDigits: 1 }) ?? "-" },
        ...(e.ganhoPorEntrega ? [{ rotulo: "Receita por entrega", valor: moeda(e.ganhoPorEntrega) }] : []),
      ],
    });
  }
  if (k) {
    itens.push({
      chave: "km",
      rotulo: "QUILOMETRAGEM",
      valor: k.total,
      formato: km,
      detalhes: k.ganhoPorKm ? [{ rotulo: "Receita por km", valor: moeda(k.ganhoPorKm) }] : [],
      nota: k.ate
        ? `Até ${DIAS[(k.ate.getDay() + 6) % 7].toLowerCase()}, ${dataHoraParaCampos(k.ate).data.split("-").reverse().slice(0, 2).join("/")} (última atualização)`
        : undefined,
    });
  }
  if (c) {
    itens.push({
      chave: "combustivel",
      rotulo: "COMBUSTÍVEL",
      valor: c.total,
      formato: moeda,
      detalhes: [
        ...(c.custoPorKm != null ? [{ rotulo: "Custo por km", valor: moeda(c.custoPorKm) }] : []),
        ...(c.receitaPorReal ? [{ rotulo: "Receita para cada R$ 1 de combustível", valor: moeda(c.receitaPorReal) }] : []),
      ],
    });
  }
  return itens;
}

function Blocos({ itens }: { itens: ItemDoResumo[] }) {
  return (
    <>
      {itens.map((item, i) => (
        <Bloco key={item.chave} ordem={i} rotulo={item.rotulo}>
          <span className={`text-2xl font-extrabold ${item.cor ?? ""}`}>
            <Numero valor={item.valor} formato={item.formato} atraso={i * 140 + 150} />
          </span>
          {item.nota && <span className="text-[11px] text-cinza-escuro">{item.nota}</span>}
          {item.detalhes.map((d) => (
            <Detalhe key={d.rotulo} rotulo={d.rotulo} valor={d.valor} />
          ))}
        </Bloco>
      ))}
    </>
  );
}

/** O que daria para ver a mais: só a primeira dica que valer, para não virar sermão. */
function dica(resumo: ResumoDaSemana) {
  if (!resumo.km) return "Atualize a quilometragem toda semana para ver quanto você roda e quanto ganha por km.";
  if (!resumo.combustivel) return "Lance o combustível como despesa para ver o custo por km rodado.";
  return null;
}

function IconeFechar() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  );
}

/**
 * Faixa de cima com o mesmo fundo do cabeçalho do Início: segue o tema do app
 * e, no Clássico em dezembro, ganha neve e pisca-pisca como lá.
 */
function Faixa({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <header className={`natal-folga relative overflow-hidden bg-linear-to-r from-marinho from-40% to-cinza-escuro to-130% text-white ${className}`}>
      <Neve />
      <PiscaPisca local="topo" fio="claro" pequeno />
      <div className="relative">{children}</div>
    </header>
  );
}

/**
 * Resumo da semana (Pro). Se algum dia ficou sem lançamento, abre antes a
 * conferência (os 7 dias com o que foi lançado em cada um, sem dizer o que
 * "falta": folga é escolha de cada um). Depois vem a retrospectiva, um número
 * por vez num cartão pequeno, e no fim o resumo completo, com as semanas
 * anteriores. Quem já viu a retrospectiva pode pular direto para o completo.
 */
export function JanelaResumoSemanal({ aoFechar }: { aoFechar: () => void }) {
  const [voltar, setVoltar] = useState(1);
  const { inicio, fim, resumo, carregando, erro } = useResumoSemanal(voltar);
  const [fase, setFase] = useState<"inicio" | "historia" | "completo">("inicio");
  const [passo, setPasso] = useState(0);
  const [diaParaLancar, setDiaParaLancar] = useState<string | null>(null);
  const [aviso, setAviso] = usePreferencia(PREFERENCIA_AVISO, true);
  const [, marcarVisto] = usePreferencia(preferenciaVisto(inicio), false);
  const fechar = useRef<HTMLButtonElement>(null);

  const itens = resumo ? itensDoResumo(resumo) : [];
  const conferencia = Boolean(fase === "inicio" && resumo && !resumo.vazia && resumo.semLancamento.length);
  // Sem dias vazios, a retrospectiva começa direto.
  const etapa = fase === "inicio" && resumo && !conferencia && !resumo.vazia ? "historia" : fase;

  useEffect(() => {
    fechar.current?.focus();
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && aoFechar();
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [aoFechar]);

  // Chegou ao resumo completo da semana passada: o cartão do Início some.
  useEffect(() => {
    if (etapa === "completo" && voltar === 1) marcarVisto(true);
  }, [etapa, voltar, marcarVisto]);

  const avancar = () => (passo + 1 < itens.length ? setPasso(passo + 1) : setFase("completo"));
  const mudarSemana = (p: number) => setVoltar((v) => Math.max(1, v + p));

  // Carregando, sem nada lançado, conferência e retrospectiva: cartão pequeno no meio da tela.
  if (etapa !== "completo") {
    const item = etapa === "historia" ? itens[passo] : null;
    return (
      <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 px-6 backdrop-blur-[3px]">
        <div role="dialog" aria-modal aria-labelledby="resumo-semana-titulo" className="surgir w-full max-w-[340px] overflow-hidden rounded-[20px] bg-fundo shadow-cartao">
          <Faixa className="px-4 pt-3 pb-3.5">
            <button ref={fechar} type="button" onClick={aoFechar} aria-label="Fechar o resumo" className="absolute -top-1 -right-2 grid size-9 place-items-center rounded-full active:bg-white/10">
              <IconeFechar />
            </button>
            <p className="text-center text-[11px] font-semibold tracking-[0.66px] text-dourado">SUA SEMANA</p>
            <h2 id="resumo-semana-titulo" className="text-center text-base font-extrabold">
              {nomeDaSemana(inicio, fim)}
            </h2>
            {item && (
              <div className="mt-2.5 flex gap-1" aria-label={`${passo + 1} de ${itens.length}`}>
                {itens.map((it, i) => (
                  <span key={it.chave} className={`h-1 flex-1 rounded-full ${i <= passo ? "bg-dourado" : "bg-white/25"}`} />
                ))}
              </div>
            )}
          </Faixa>

          {erro ? (
            <p className="px-4 py-10 text-center text-[13px] text-negativo">{erro.message}</p>
          ) : carregando || !resumo ? (
            <p className="py-10 text-center text-[13px] text-cinza-escuro">Carregando...</p>
          ) : resumo.vazia ? (
            <p className="px-4 py-10 text-center text-[13px] text-cinza-escuro">Nada lançado nesta semana.</p>
          ) : conferencia ? (
            <div className="flex flex-col gap-3 px-4 pt-4 pb-4">
              <div className="flex flex-col gap-1 text-center">
                <h3 className="text-base font-extrabold">Antes de ver, confira a semana</h3>
                <p className="text-[13px] text-cinza-escuro">
                  Sem lançamentos em: <b>{resumo.semLancamento.map((i) => DIAS[i]).join(", ")}</b>.
                </p>
              </div>
              <div className="rounded-[14px] border border-black/8 bg-white px-1 py-1.5 shadow-cartao">
                <FaixaDias resumo={resumo} inicio={inicio} aoEscolherDia={setDiaParaLancar} />
              </div>
              <Legenda />
              <p className="text-center text-[12px] text-cinza-escuro">Se faltou algo, toque no dia para lançar. Se foi folga, é só seguir.</p>
              <Botao type="button" onClick={() => setFase("historia")}>
                Ver resumo
              </Botao>
            </div>
          ) : (
            item && (
              <button type="button" onClick={avancar} className="flex w-full flex-col items-center gap-2 px-5 pt-7 pb-4 text-center">
                <span key={item.chave} className="surgir flex w-full flex-col items-center gap-2">
                  <span className="text-[12px] font-semibold tracking-[0.72px] text-cinza">{item.rotulo}</span>
                  <span className={`text-[40px] leading-none font-black ${item.cor ?? ""}`}>
                    <Numero valor={item.valor} formato={item.formato} atraso={250} />
                  </span>
                  {item.nota && <span className="text-[11px] text-cinza-escuro">{item.nota}</span>}
                  {item.detalhes.length > 0 && (
                    <span className="mt-2 flex w-full flex-col gap-1.5 rounded-[12px] bg-white px-3.5 py-2.5 shadow-cartao">
                      {item.detalhes.map((d) => (
                        <Detalhe key={d.rotulo} rotulo={d.rotulo} valor={d.valor} />
                      ))}
                    </span>
                  )}
                </span>
                <span className="mt-4 animate-pulse text-[12px] font-semibold text-dourado-texto">
                  {passo + 1 < itens.length ? "Toque para continuar" : "Toque para ver o resumo"}
                </span>
              </button>
            )
          )}
          {item && (
            <button type="button" onClick={() => setFase("completo")} className="w-full pb-3.5 text-[12px] text-cinza-escuro underline">
              Pular para o resumo
            </button>
          )}
        </div>
        {diaParaLancar && <PainelLancamento dia={diaParaLancar} aoFechar={() => setDiaParaLancar(null)} />}
      </div>
    );
  }

  // Resumo completo: tudo junto, com as setas para as semanas anteriores.
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 backdrop-blur-[2px] sm:px-6">
      <div role="dialog" aria-modal aria-labelledby="resumo-semana-titulo" className="surgir flex h-full w-full flex-col overflow-hidden bg-fundo sm:h-auto sm:max-h-[90dvh] sm:max-w-[420px] sm:rounded-[18px]">
        <Faixa className="px-4 pt-[calc(env(safe-area-inset-top)+14px)] pb-4 sm:pt-4">
          <button ref={fechar} type="button" onClick={aoFechar} aria-label="Fechar o resumo" className="absolute -top-1 -right-1 grid size-9 place-items-center rounded-full active:bg-white/10">
            <IconeFechar />
          </button>
          <p className="text-center text-[11px] font-semibold tracking-[0.66px] text-dourado">SUA SEMANA</p>
          <div className="mt-1 flex items-center justify-between gap-2">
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
        </Faixa>

        <div className="flex flex-1 flex-col gap-3 overflow-y-auto px-4 pt-4 pb-[calc(env(safe-area-inset-bottom)+16px)]">
          {erro ? (
            <p className="text-center text-[13px] text-negativo">{erro.message}</p>
          ) : carregando || !resumo ? (
            <p className="py-10 text-center text-[13px] text-cinza-escuro">Carregando...</p>
          ) : resumo.vazia ? (
            <p className="py-10 text-center text-[13px] text-cinza-escuro">Nada lançado nesta semana.</p>
          ) : (
            <>
              <div className="surgir rounded-[14px] border border-black/8 bg-white px-2 py-1.5 shadow-cartao">
                <FaixaDias resumo={resumo} inicio={inicio} aoEscolherDia={setDiaParaLancar} />
              </div>
              {resumo.semLancamento.length > 0 && (
                <p className="text-center text-[11px] text-cinza-escuro">
                  Sem lançamentos em: {resumo.semLancamento.map((i) => DIAS[i]).join(", ")}. Toque no dia para lançar.
                </p>
              )}
              <Blocos itens={itens} />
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
