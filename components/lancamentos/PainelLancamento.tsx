"use client";

import Image from "next/image";
import Link from "next/link";
import { PainelInferior } from "@/components/ui/PainelInferior";

const CLASSE_OPCAO =
  "flex w-full items-center gap-3.5 rounded-[12px] border border-cinza-claro bg-white py-3.5 pr-4 pl-3.5 text-left";

function ConteudoOpcao({ icone, fundo, titulo, descricao }: { icone: string; fundo: string; titulo: string; descricao: string }) {
  return (
    <>
      <span className={`grid size-[52px] shrink-0 place-items-center rounded-full ${fundo}`}>
        <Image src={icone} alt="" width={26} height={26} />
      </span>
      <span className="flex flex-1 flex-col gap-0.5">
        <span className="text-base font-extrabold">{titulo}</span>
        <span className="text-xs text-[#6b7080]">{descricao}</span>
      </span>
      <span aria-hidden className="text-[22px] font-medium text-cinza-escuro">
        ›
      </span>
    </>
  );
}

/**
 * Painel do botão (+): Receita e Despesa. Dentro de cada uma a pessoa escolhe
 * se é do corre ou pessoal (salário e bolsa entram como receita pessoal). Com `dia` (toque num dia
 * vazio do calendário do Início), o formulário já abre com aquela data.
 */
export function PainelLancamento({ aoFechar, dia }: { aoFechar: () => void; dia?: string }) {
  const naData = dia ? `?data=${dia}` : "";

  return (
    <PainelInferior idTitulo="painel-lancamento-titulo" aoFechar={aoFechar}>
      <div className="flex flex-col gap-0.5">
        <h2 id="painel-lancamento-titulo" className="text-lg font-extrabold">
          O que você quer lançar?
        </h2>
        <p className="text-xs text-cinza-escuro">
          {dia ? `Para ${dia.split("-").reverse().join("/")}. Escolha o tipo de registro` : "Escolha o tipo de registro"}
        </p>
      </div>
      {/* Sem cliente, a tela da receita explica o cadastro e ainda deixa lançar a pessoal. */}
      <Link href={`/novo/receita${naData}`} onClick={aoFechar} className={CLASSE_OPCAO}>
        <ConteudoOpcao
          icone="/icones/seta-receita.svg"
          fundo="bg-positivo/12"
          titulo="Receita"
          descricao="Entrega, corrida, gorjeta, salário, bolsa"
        />
      </Link>
      <Link href={`/novo/despesa${naData}`} onClick={aoFechar} className={CLASSE_OPCAO}>
        <ConteudoOpcao
          icone="/icones/seta-despesa.svg"
          fundo="bg-negativo/12"
          titulo="Despesa"
          descricao="Combustível, peças, diária, mercado, contas"
        />
      </Link>
      <p className="text-center text-[11px] text-cinza-escuro">
        Para cadastrar clientes e categorias, use o módulo Cadastro na tela inicial.
      </p>
      <button
        type="button"
        onClick={aoFechar}
        className="w-full rounded-[10px] border border-cinza-claro py-[13px] text-[15px] font-semibold"
      >
        Cancelar
      </button>
    </PainelInferior>
  );
}
