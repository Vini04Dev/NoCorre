"use client";

import { useState } from "react";
import { Exportar } from "./Exportar";
import { Importar } from "@/components/importar/Importar";
import { Alternador } from "@/components/ui/Alternador";
import { CabecalhoTela } from "@/components/ui/CabecalhoTela";

/** Perfil › Exportar e importar. Regras e decisões em docs/exportar-importar.md. */
export function TelaDados() {
  const [aba, setAba] = useState<"exportar" | "importar">("exportar");
  return (
    <main className="flex min-h-dvh flex-col gap-4 px-5 pt-[calc(env(safe-area-inset-top)+12px)] pb-[calc(env(safe-area-inset-bottom)+26px)] lg:px-6">
      <CabecalhoTela titulo="Exportar e importar" voltarPara="/perfil" />
      <Alternador
        rotulo="O que fazer"
        opcoes={[
          { valor: "exportar", rotulo: "Exportar" },
          { valor: "importar", rotulo: "Importar" },
        ]}
        valor={aba}
        aoMudar={setAba}
      />
      {aba === "exportar" ? <Exportar /> : <Importar />}
    </main>
  );
}
