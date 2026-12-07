"use client";

import { useState } from "react";
import { CARTAO } from "@/components/exportar/partes";
import { AvisoErro } from "@/components/ui/AvisoErro";
import { ConfirmarExclusao } from "@/components/ui/ConfirmarExclusao";
import { useDesfazerImportacao, useImportacoes, type Importacao } from "@/hooks/useImportacoes";
import { dataHoraTexto } from "@/lib/arquivos/planilha";

/** Lista das importações, com "Desfazer" (apaga todos os lançamentos que vieram nela). */
export function ImportacoesFeitas() {
  const { data: importacoes = [] } = useImportacoes();
  const desfazer = useDesfazerImportacao();
  const [confirmar, setConfirmar] = useState<Importacao | null>(null);
  if (!importacoes.length) return null;

  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-[11px] font-semibold tracking-[0.66px] text-cinza">IMPORTAÇÕES FEITAS</h2>
      <AvisoErro mensagem={desfazer.error?.message} />
      <ul className="flex flex-col gap-2">
        {importacoes.map((imp) => (
          <li key={imp.id} className={`${CARTAO} flex items-center justify-between gap-3 py-2.5 text-xs`}>
            <span className="flex flex-col">
              <span className="font-semibold">{dataHoraTexto(imp.quando)}</span>
              <span className="text-[11px] text-cinza-escuro">
                {imp.total} {imp.total === 1 ? "lançamento" : "lançamentos"}
              </span>
            </span>
            <button type="button" onClick={() => setConfirmar(imp)} className="text-xs font-bold text-negativo">
              Desfazer
            </button>
          </li>
        ))}
      </ul>
      {confirmar && (
        <ConfirmarExclusao
          titulo="Desfazer importação?"
          mensagem={`Os ${confirmar.total} lançamentos dessa importação serão apagados, inclusive se você editou algum depois. Clientes e categorias criados ficam.`}
          rotuloConfirmar="Desfazer"
          excluindo={desfazer.isPending}
          aoCancelar={() => setConfirmar(null)}
          aoConfirmar={() => desfazer.mutate(confirmar.id, { onSettled: () => setConfirmar(null) })}
        />
      )}
    </section>
  );
}
