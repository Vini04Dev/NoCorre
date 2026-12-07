"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";
import { dataHoraTexto } from "@/lib/arquivos/planilha";
import { resumir, tabelaExtrato, type DadosPeriodo } from "@/lib/exportar";
import { formatarMoeda } from "@/lib/formatar";

type Props = {
  conteudo: "extrato" | "relatorio";
  dados: DadosPeriodo;
  periodo: string;
  nome: string;
  nomeCarteira: (id: string | null) => string;
  aoTerminar: () => void;
};

const moeda = (valor: number) => formatarMoeda(valor);

/**
 * Versão para imprimir ou salvar em PDF: o app monta a página e abre a
 * impressão do aparelho ("Salvar como PDF" no celular e no computador). Sem
 * biblioteca de PDF. Fica fora da tela (só aparece na impressão, pelo CSS
 * .area-impressao em globals.css).
 */
export function Impressao({ conteudo, dados, periodo, nome, nomeCarteira, aoTerminar }: Props) {
  useEffect(() => {
    const terminar = () => aoTerminar();
    window.addEventListener("afterprint", terminar);
    // Um quadro para a página de impressão existir antes de abrir a janela.
    const quadro = requestAnimationFrame(() => window.print());
    return () => {
      cancelAnimationFrame(quadro);
      window.removeEventListener("afterprint", terminar);
    };
  }, [aoTerminar]);

  const resumo = resumir(dados);
  const extrato = tabelaExtrato(dados, nomeCarteira).slice(1);

  return createPortal(
    <div className="area-impressao text-[11px] text-black">
      <header className="mb-4 flex items-end justify-between border-b border-black pb-2">
        <div>
          <p className="text-lg font-extrabold">{conteudo === "relatorio" ? "Relatório" : "Extrato"} · No Corre!</p>
          <p>
            {nome} · {periodo}
          </p>
        </div>
        <p>Gerado em {dataHoraTexto(new Date())}</p>
      </header>

      {conteudo === "relatorio" && (
        <section className="mb-5 flex flex-col gap-3">
          <table className="w-full max-w-md">
            <tbody>
              {[
                ["Recebido do corre", resumo.recebidoCorre],
                ["Outras entradas", resumo.outrasEntradas],
                ["Despesas do corre", -resumo.despesasCorre],
                ["Despesas pessoais", -resumo.despesasPessoais],
                ["Saldo do período", resumo.saldo],
                ["Sobrou só do corre", resumo.sobrouDoCorre],
                ["A receber (pendente)", resumo.pendentes],
              ].map(([rotulo, valor]) => (
                <tr key={rotulo as string} className="border-b border-black/15">
                  <td className="py-1">{rotulo}</td>
                  <td className="py-1 text-right font-bold">{moeda(valor as number)}</td>
                </tr>
              ))}
              <tr>
                <td className="py-1">Entregas</td>
                <td className="py-1 text-right font-bold">{resumo.entregas}</td>
              </tr>
            </tbody>
          </table>
          {resumo.porCliente.length > 0 && (
            <table className="w-full max-w-md">
              <thead>
                <tr className="border-b border-black text-left">
                  <th className="py-1">Recebido por cliente</th>
                  <th className="py-1 text-right">Entregas</th>
                  <th className="py-1 text-right">Valor</th>
                </tr>
              </thead>
              <tbody>
                {resumo.porCliente.map((c) => (
                  <tr key={c.nome} className="border-b border-black/15">
                    <td className="py-1">{c.nome}</td>
                    <td className="py-1 text-right">{c.entregas}</td>
                    <td className="py-1 text-right">{moeda(c.valor)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {resumo.porCategoriaDespesa.length > 0 && (
            <table className="w-full max-w-md">
              <thead>
                <tr className="border-b border-black text-left">
                  <th className="py-1">Despesas por categoria</th>
                  <th className="py-1">Tipo</th>
                  <th className="py-1 text-right">Valor</th>
                </tr>
              </thead>
              <tbody>
                {resumo.porCategoriaDespesa.map((c) => (
                  <tr key={`${c.nome}-${c.doCorre}`} className="border-b border-black/15">
                    <td className="py-1">{c.nome}</td>
                    <td className="py-1">{c.doCorre ? "Do corre" : "Pessoal"}</td>
                    <td className="py-1 text-right">{moeda(c.valor)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}

      <table className="w-full">
        <thead>
          <tr className="border-b border-black text-left">
            <th className="py-1 pr-2">Data</th>
            <th className="py-1 pr-2">Tipo</th>
            <th className="py-1 pr-2">Categoria</th>
            <th className="py-1 pr-2">Descrição / cliente</th>
            <th className="py-1 pr-2">Situação</th>
            <th className="py-1 text-right">Valor</th>
          </tr>
        </thead>
        <tbody>
          {extrato.map((linha, i) => (
            <tr key={i} className="border-b border-black/15 break-inside-avoid">
              <td className="py-0.5 pr-2 whitespace-nowrap">{dataHoraTexto(linha[0] as Date)}</td>
              <td className="py-0.5 pr-2">{linha[1] as string}</td>
              <td className="py-0.5 pr-2">{linha[2] as string}</td>
              <td className="py-0.5 pr-2">{[linha[4], linha[3]].filter(Boolean).join(" · ")}</td>
              <td className="py-0.5 pr-2">{linha[6] as string}</td>
              <td className="py-0.5 text-right whitespace-nowrap">{moeda(linha[5] as number)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {extrato.length === 0 && <p className="py-4">Nenhum lançamento no período.</p>}
    </div>,
    document.body,
  );
}
