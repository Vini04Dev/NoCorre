"use client";

import { useEffect, useRef } from "react";

type Props = {
  rotulo: string;
  className?: string;
  children: React.ReactNode;
};

/** Quanto o mouse precisa andar para virar arraste (abaixo disso é clique). */
const LIMIAR_PX = 5;

/**
 * Faixa que rola para o lado, como um scroll horizontal. No celular o dedo já
 * rola sozinho; no computador dá para segurar com o mouse e arrastar. Soltar
 * depois de arrastar não abre o item que estava embaixo do mouse. O item com
 * aria-current (o escolhido) aparece na faixa ao abrir a tela.
 */
export function FaixaArrastavel({ rotulo, className = "", children }: Props) {
  const faixa = useRef<HTMLElement>(null);
  const arraste = useRef<{ x: number; rolagem: number; moveu: boolean } | null>(null);

  useEffect(() => {
    const elemento = faixa.current;
    const atual = elemento?.querySelector<HTMLElement>("[aria-current]");
    if (!elemento || !atual) return;
    const dentro = atual.getBoundingClientRect().left - elemento.getBoundingClientRect().left + elemento.scrollLeft;
    elemento.scrollLeft = dentro - (elemento.clientWidth - atual.offsetWidth) / 2;
  }, [children]);

  function aoApertar(evento: React.PointerEvent<HTMLElement>) {
    if (evento.pointerType !== "mouse" || evento.button !== 0 || !faixa.current) return;
    arraste.current = { x: evento.clientX, rolagem: faixa.current.scrollLeft, moveu: false };
  }

  function aoMover(evento: React.PointerEvent<HTMLElement>) {
    const atual = arraste.current;
    if (!atual || !faixa.current) return;
    const andou = evento.clientX - atual.x;
    if (!atual.moveu && Math.abs(andou) < LIMIAR_PX) return;
    if (!atual.moveu) {
      atual.moveu = true;
      faixa.current.setPointerCapture(evento.pointerId);
    }
    faixa.current.scrollLeft = atual.rolagem - andou;
  }

  function aoSoltar(evento: React.PointerEvent<HTMLElement>) {
    if (faixa.current?.hasPointerCapture(evento.pointerId)) faixa.current.releasePointerCapture(evento.pointerId);
    // Mantém o "moveu" até o clique que vem logo depois, para cancelá-lo.
    setTimeout(() => (arraste.current = null), 0);
  }

  return (
    <nav
      ref={faixa}
      aria-label={rotulo}
      onPointerDown={aoApertar}
      onPointerMove={aoMover}
      onPointerUp={aoSoltar}
      onPointerCancel={aoSoltar}
      onClickCapture={(evento) => {
        if (arraste.current?.moveu) {
          evento.preventDefault();
          evento.stopPropagation();
        }
      }}
      onDragStart={(evento) => evento.preventDefault()}
      className={`flex cursor-grab gap-2 overflow-x-auto overscroll-x-contain [scrollbar-width:none] select-none active:cursor-grabbing [&::-webkit-scrollbar]:hidden ${className}`}
    >
      {children}
    </nav>
  );
}
