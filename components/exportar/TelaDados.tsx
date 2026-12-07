"use client";

import { useState } from "react";
import { Exportar } from "./Exportar";
import { CARTAO, ICONE, Icone } from "./partes";
import { Alternador } from "@/components/ui/Alternador";
import { CabecalhoTela } from "@/components/ui/CabecalhoTela";

/**
 * Perfil › Exportar e importar. Regras e decisões em docs/exportar-importar.md.
 * O importar (components/importar) está pronto no código, mas fica fechado com
 * "Em breve" até o fluxo de conferência ser simplificado.
 */
export function TelaDados() {
  const [aba, setAba] = useState<"exportar" | "importar">("exportar");
  return (
    <main className="flex min-h-dvh flex-col gap-4 px-5 pt-[calc(env(safe-area-inset-top)+12px)] pb-[calc(env(safe-area-inset-bottom)+26px)] lg:px-6">
      <CabecalhoTela titulo="Exportar e importar" voltarPara="/perfil" />
      <Alternador
        rotulo="O que fazer"
        opcoes={[
          { valor: "exportar", rotulo: "Exportar" },
          { valor: "importar", rotulo: "Importar · Em breve" },
        ]}
        valor={aba}
        aoMudar={setAba}
      />
      {aba === "exportar" ? (
        <Exportar />
      ) : (
        <div className={`${CARTAO} flex flex-col items-center gap-2 py-6 text-center text-xs`}>
          <Icone d={ICONE.baixar} />
          <span className="w-fit rounded-full bg-dourado-claro px-2.5 py-0.5 text-[10px] font-bold tracking-[0.6px]">EM BREVE</span>
          <p className="text-[13px] font-bold">Trazer dados de outros apps</p>
          <p className="max-w-xs text-cinza-escuro">
            Em breve você vai poder trazer seus lançamentos de outros apps de finanças, de planilhas e do extrato do banco.
          </p>
        </div>
      )}
    </main>
  );
}
