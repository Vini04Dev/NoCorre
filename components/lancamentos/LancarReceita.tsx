"use client";

import { useState } from "react";
import { Alternador } from "@/components/ui/Alternador";
import { FormularioEntrada } from "./FormularioEntrada";
import { FormularioReceita } from "./FormularioReceita";

type Origem = "corre" | "pessoal";

/**
 * Nova receita com "Essa receita é: Do corre | Pessoal", no mesmo formato da
 * despesa. Do corre é a receita de cliente (entrega, corrida, gorjeta);
 * Pessoal é a outra entrada (salário, bolsa, ajuda), que não tem cliente.
 * Cada lado continua salvando na própria tabela.
 */
export function LancarReceita({ dataInicial, inicial = "corre" }: { dataInicial?: string; inicial?: Origem }) {
  const [origem, setOrigem] = useState<Origem>(inicial);
  const topo = (
    <div className="flex flex-col gap-1">
      <Alternador
        rotulo="Essa receita é"
        opcoes={[
          { valor: "corre", rotulo: "Do corre" },
          { valor: "pessoal", rotulo: "Pessoal" },
        ]}
        valor={origem}
        aoMudar={setOrigem}
      />
      <p className="text-[11px] text-cinza-escuro">
        {origem === "corre"
          ? "Entrega, corrida, gorjeta. Aparece em Recebidos › Do corre."
          : "Salário, bolsa, ajuda: dinheiro fora do corre. Aparece em Recebidos › Pessoais, sem contar como entrega."}
      </p>
    </div>
  );

  return origem === "corre" ? (
    <FormularioReceita dataInicial={dataInicial} topo={topo} />
  ) : (
    <FormularioEntrada dataInicial={dataInicial} topo={topo} />
  );
}
