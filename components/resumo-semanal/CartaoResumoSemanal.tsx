"use client";

import Image from "next/image";
import { useState } from "react";
import { createPortal } from "react-dom";
import { usePlano } from "@/hooks/usePlano";
import { usePreferencia } from "@/hooks/usePreferencia";
import { useResumoSemanal } from "@/hooks/useResumoSemanal";
import { JanelaResumoSemanal, PREFERENCIA_AVISO, preferenciaVisto } from "./JanelaResumoSemanal";

/**
 * A janela vai direto na casca do app (onde vivem as cores do tema), fora da
 * tela: no Resumo (telas largas) o botão fica numa coluna sticky, que prende o
 * z-index dela, e os ícones com filtro do tema escuro, na lista ao lado,
 * acabavam desenhados por cima.
 */
function Janela({ aoFechar }: { aoFechar: () => void }) {
  return createPortal(<JanelaResumoSemanal aoFechar={aoFechar} />, document.querySelector(".casca-app") ?? document.body);
}

/**
 * Cartão do Início (Pro): avisa que o resumo da semana passada está pronto e
 * fica até a pessoa abrir. Não abre sozinho: ela pode querer lançar o fim de
 * semana antes. Semana sem nenhum lançamento não gera aviso.
 */
export function CartaoResumoSemanal() {
  const { ehPro } = usePlano();
  const [aviso] = usePreferencia(PREFERENCIA_AVISO, true);
  const { inicio, resumo } = useResumoSemanal(1, ehPro && aviso);
  const [visto] = usePreferencia(preferenciaVisto(inicio), false);
  const [aberto, setAberto] = useState(false);

  if (!aberto && (!ehPro || !aviso || visto || !resumo || resumo.vazia)) return null;

  return (
    <>
      {!visto && (
        <button
          type="button"
          onClick={() => setAberto(true)}
          className="surgir flex items-center gap-3 rounded-[12px] border border-dourado/60 bg-white px-3.5 py-2.5 text-left shadow-cartao"
        >
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-cinza-fundo">
            <Image src="/icones/calendario-linha.svg" alt="" width={20} height={20} />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-[13px] font-bold">Seu resumo da semana está pronto</span>
            <span className="text-[11px] text-cinza-escuro">Lançou tudo? Toque para ver.</span>
          </span>
          <span aria-hidden className="text-lg text-cinza">
            ›
          </span>
        </button>
      )}
      {aberto && <Janela aoFechar={() => setAberto(false)} />}
    </>
  );
}

/** Atalho do Resumo (extrato) para abrir o resumo da semana a qualquer hora, com ou sem o aviso. */
export function BotaoResumoSemanal() {
  const { ehPro } = usePlano();
  const [aberto, setAberto] = useState(false);
  if (!ehPro) return null;
  return (
    <>
      <button type="button" onClick={() => setAberto(true)} aria-label="Resumo da semana" title="Resumo da semana" className="p-1">
        <Image src="/icones/calendario-linha.svg" alt="" width={22} height={22} />
      </button>
      {aberto && <Janela aoFechar={() => setAberto(false)} />}
    </>
  );
}
