"use client";

import { useSearchParams } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { Botao } from "@/components/ui/Botao";
import { PainelInferior } from "@/components/ui/PainelInferior";
import { useAvisoForcado } from "@/hooks/useAvisoForcado";
import { useNovidadesPendentes } from "@/hooks/useNovidades";
import { usePerfil } from "@/hooks/usePerfil";
import { filaSegurada, ouvirFilaAvisos } from "@/lib/fila-avisos";

const chave = (ano: number) => `nocorre:natal-visto:${ano}`;

/** 25 de dezembro no horário do aparelho e ainda não visto neste ano. */
function ehHoraDoNatal() {
  const hoje = new Date();
  if (hoje.getMonth() !== 11 || hoje.getDate() !== 25 || filaSegurada()) return false;
  try {
    return localStorage.getItem(chave(hoje.getFullYear())) !== "1";
  } catch {
    return true;
  }
}

/** Árvore de linha, no estilo dos ícones do app (sem emoji). */
function Arvore() {
  return (
    <svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12 2.5l1 2 2.2.3-1.6 1.5.4 2.2-2-1-2 1 .4-2.2-1.6-1.5 2.2-.3z" className="text-dourado" stroke="currentColor" />
      <path d="M12 8.5l-4 5h2.2L7 18h10l-3.2-4.5H16z" />
      <path d="M11 18v3h2v-3" />
    </svg>
  );
}

/**
 * Pop-up de Feliz Natal: abre sozinho no dia 25 de dezembro, uma vez por ano
 * em cada aparelho, depois do aviso de atualização e do convite do Pro (se
 * houver). Vale para todos os temas. `?aviso=natal` abre na hora para conferir
 * (Painel do sistema).
 */
export function AvisoNatal() {
  const hojeEhNatal = useSyncExternalStore(ouvirFilaAvisos, ehHoraDoNatal, () => false);
  const [novidadesPendentes] = useNovidadesPendentes();
  const [forcado, limparForcado] = useAvisoForcado("natal");
  const outraPrevia = (useSearchParams().get("aviso") ?? "natal") !== "natal";
  const { data: perfil } = usePerfil();
  const [fechado, setFechado] = useState(false);

  const normal = hojeEhNatal && !novidadesPendentes && !outraPrevia && !fechado;
  if (!normal && !forcado) return null;

  function fechar() {
    setFechado(true);
    limparForcado();
    if (!forcado) {
      try {
        localStorage.setItem(chave(new Date().getFullYear()), "1");
      } catch {
        // Sem armazenamento, o aviso pode voltar no mesmo dia; não tem problema.
      }
    }
  }

  const nome = perfil?.nome?.trim().split(/\s+/)[0];

  return (
    <PainelInferior idTitulo="natal-titulo" aoFechar={fechar} centralizado>
      <div className="flex flex-col items-center gap-3 text-center">
        <span className="flex size-20 items-center justify-center rounded-full bg-marinho text-white">
          <Arvore />
        </span>
        <h2 id="natal-titulo" className="text-xl font-extrabold">
          Feliz Natal{nome ? `, ${nome}` : ""}!
        </h2>
        <p className="text-[13px] text-cinza-escuro">
          Obrigado por correr com a gente este ano. Que o seu Natal seja de descanso, perto de quem você gosta.
        </p>
        <p className="text-[13px] text-cinza-escuro">E se hoje for dia de corre, que venham muitas entregas e boas gorjetas.</p>
      </div>
      <Botao onClick={fechar}>Valeu!</Botao>
    </PainelInferior>
  );
}
