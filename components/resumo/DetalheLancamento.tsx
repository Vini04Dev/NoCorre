"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AvisoErro } from "@/components/ui/AvisoErro";
import { Botao, classeBotao } from "@/components/ui/Botao";
import { CabecalhoTela } from "@/components/ui/CabecalhoTela";
import { NavegacaoDetalhe } from "./NavegacaoDetalhe";
import { ConfirmarExclusao } from "@/components/ui/ConfirmarExclusao";
import { useCarteiras } from "@/hooks/useCarteiras";
import { useContasFixas } from "@/hooks/useContasFixas";
import { useExcluirLancamento, useMarcarComoPago } from "@/hooks/useLancamentos";
import { useMeta } from "@/hooks/useMetas";
import { useDespesa, useReceita, type Despesa, type Receita } from "@/hooks/useMovimentacoes";
import { contaComoEntrega } from "@/lib/categorias-padrao";
import { principalEntre } from "@/lib/carteiras";
import { dataHoraCompleta } from "@/lib/data";
import { formatarMoeda } from "@/lib/formatar";

const ROTULO_FORMA = { pix: "Pix", dinheiro: "Dinheiro" } as const;

type Props = { tipo: "receita"; id: string } | { tipo: "despesa"; id: string };

/**
 * Detalhe de uma receita ou despesa, com Editar, Excluir e, se pendente, Marcar
 * como pago. Mostra só o que ajuda a entender o lançamento: a carteira aparece
 * para quem tem mais de uma (no plano grátis só existe a Principal, e a linha
 * seria ruído); quantidade e valor unitário só quando há mais de um item (com
 * um, repetiriam o total); no Fixo, que não é entrega, não aparecem. Na
 * despesa, se é do corre ou pessoal e qual conta fixa ela pagou.
 */
export function DetalheLancamento(props: Props) {
  // Os dois hooks rodam sempre (regra dos hooks); só um deles tem o id certo.
  const receita = useReceita(props.tipo === "receita" ? props.id : "");
  const despesa = useDespesa(props.tipo === "despesa" ? props.id : "");
  const consulta = props.tipo === "receita" ? receita : despesa;
  const titulo = props.tipo === "receita" ? "Detalhe da receita" : "Detalhe da despesa";

  if (consulta.isPending) {
    return <p className="p-6 text-center text-[13px] text-cinza-escuro">Carregando...</p>;
  }
  if (!consulta.data) {
    return (
      <div className="flex flex-col items-center gap-3 p-6 text-center text-[13px]">
        <p>{consulta.error?.message ?? "Lançamento não encontrado."}</p>
        <Link href="/resumo" className="font-black text-dourado">
          Voltar para o Resumo
        </Link>
      </div>
    );
  }

  return props.tipo === "receita" ? (
    <Conteudo titulo={titulo} receita={receita.data!} />
  ) : (
    <Conteudo titulo={titulo} despesa={despesa.data!} />
  );
}

function Conteudo({ titulo, receita, despesa }: { titulo: string; receita?: Receita; despesa?: Despesa }) {
  const router = useRouter();
  const excluir = useExcluirLancamento();
  const marcarPago = useMarcarComoPago();
  const [confirmando, setConfirmando] = useState(false);
  const conta = useMeta(despesa?.meta_id ?? "").data;
  const { data: carteiras = [] } = useCarteiras();
  const { data: contasFixas = [] } = useContasFixas();

  const lancamento = (receita ?? despesa)!;
  const pendente = receita?.status_pagamento === "pendente";
  const valor = formatarMoeda(lancamento.valor_total ?? 0);
  const caminho = receita ? `/resumo/receita/${receita.id}` : `/resumo/despesa/${despesa!.id}`;

  // Carteira: sem carteira (null) é a principal. Só com duas ou mais faz sentido mostrar.
  const nomeCarteira =
    carteiras.length > 1
      ? (carteiras.find((c) => c.id === lancamento.carteira_id) ?? principalEntre(carteiras))?.nome
      : undefined;
  const contaFixa = despesa?.conta_fixa_id ? contasFixas.find((c) => c.id === despesa.conta_fixa_id) : undefined;
  const linha = (rotulo: string, texto: string | null | undefined): [string, string][] => (texto ? [[rotulo, texto]] : []);
  const itens = (quantidade: number, unitario: number, nome: string): [string, string][] =>
    quantidade > 1
      ? [
          [nome, String(quantidade)],
          ["Valor unitário", formatarMoeda(unitario)],
        ]
      : [];

  const linhas: [string, string][] = receita
    ? [
        ["Cliente", receita.clientes?.nome ?? "–"],
        ["Categoria", receita.tipo],
        ["Data e hora", dataHoraCompleta(new Date(receita.data_hora))],
        ...(contaComoEntrega(receita.tipo) ? itens(receita.quantidade, receita.valor_unitario, "Quantidade") : []),
        ["Total", valor],
        ["Pagamento", receita.forma_pagamento ? ROTULO_FORMA[receita.forma_pagamento] : "Não informado"],
        ...linha("Carteira", nomeCarteira),
        ...linha("Observação", receita.observacao),
      ]
    : [
        ["Descrição", despesa!.observacao || "–"],
        ["Categoria", despesa!.tipo],
        ["Tipo de gasto", despesa!.do_corre ? "Do corre" : "Pessoal"],
        ["Data e hora", dataHoraCompleta(new Date(despesa!.data_hora))],
        ...itens(despesa!.quantidade, despesa!.valor_unitario, "Quantidade"),
        ["Total", valor],
        ...linha("Carteira", nomeCarteira),
        ...linha("Conta fixa", contaFixa?.descricao),
        ...linha("Conta paga", conta?.nome),
      ];

  const etiqueta = receita
    ? pendente
      ? { texto: "Pendente", classe: "bg-pendente/15 text-pendente" }
      : { texto: "Recebido", classe: "bg-recebido/12 text-recebido" }
    : despesa!.do_corre
      ? { texto: "Despesa do corre", classe: "bg-negativo/12 text-negativo" }
      : { texto: "Despesa pessoal", classe: "bg-negativo/12 text-negativo" };

  const mensagemExclusao = pendente
    ? `Essa receita ainda não foi paga (${valor} a receber). Excluir mesmo assim?`
    : receita
      ? `Essa receita de ${valor} sai do extrato e do saldo.`
      : `Essa despesa de ${valor} sai do extrato e do saldo.`;

  return (
    <div className="flex min-h-dvh flex-col">
      <main className="flex flex-col gap-3 px-[17px] pt-[calc(env(safe-area-inset-top)+12px)]">
        <CabecalhoTela titulo={titulo} voltarPara="/resumo" />
        <NavegacaoDetalhe atual={{ tipo: receita ? "receita" : "despesa", id: lancamento.id }} />
        <AvisoErro mensagem={excluir.error?.message ?? marcarPago.error?.message} />

        <section className="flex flex-col gap-2 rounded-[12px] border border-black/8 bg-white p-4 shadow-cartao">
          <div className="flex items-center gap-3">
            <span
              className={`grid size-10 place-items-center rounded-full ${receita ? "bg-positivo/12" : "bg-negativo/12"}`}
            >
              <Image
                src={receita ? "/icones/seta-receita.svg" : "/icones/seta-despesa.svg"}
                alt=""
                width={22}
                height={22}
              />
            </span>
            <span className="flex-1 text-sm font-semibold">{lancamento.tipo}</span>
            <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${etiqueta.classe}`}>
              {etiqueta.texto}
            </span>
          </div>
          <p
            className={`text-[30px] font-extrabold ${
              receita ? (pendente ? "text-pendente" : "text-positivo") : "text-negativo"
            }`}
          >
            {receita ? "+" : "–"} {valor}
          </p>
          {pendente && (
            <p className="text-xs text-cinza-escuro">
              Ainda não recebido. Este valor aparece em Pendentes e não entra no saldo até ser marcado como pago.
            </p>
          )}
        </section>

        <dl className="rounded-[12px] border border-black/8 bg-white px-4 py-1 shadow-cartao">
          {linhas.map(([rotulo, texto]) => (
            <div key={rotulo} className="flex justify-between gap-4 border-b border-black/6 py-[11px] last:border-b-0">
              <dt className="text-xs text-cinza-escuro">{rotulo}</dt>
              <dd className="text-right text-xs font-semibold">{texto}</dd>
            </div>
          ))}
        </dl>
      </main>

      <div className="sticky bottom-0 mt-auto flex flex-col gap-2.5 bg-fundo px-[17px] pt-2.5 pb-[calc(env(safe-area-inset-bottom)+26px)]">
        {pendente && (
          <Botao onClick={() => marcarPago.mutate(receita!.id)} disabled={marcarPago.isPending}>
            {marcarPago.isPending ? "Salvando..." : "Marcar como pago"}
          </Botao>
        )}
        <div className="grid grid-cols-2 gap-2.5">
          <Link href={`${caminho}/editar`} className={classeBotao("contorno")}>
            Editar
          </Link>
          <Botao variante="perigo" onClick={() => setConfirmando(true)}>
            Excluir
          </Botao>
        </div>
        {/* Quem lançou salário de outro emprego como entrega consegue corrigir sem perder o valor. */}
        {receita && (
          <Link href={`/novo/entrada?de=${receita.id}`} className="text-center text-xs text-cinza-escuro">
            Não é do corre (salário, bolsa, ajuda)? <span className="font-bold text-dourado">Mover para outra entrada</span>
          </Link>
        )}
      </div>

      {confirmando && (
        <ConfirmarExclusao
          titulo={receita ? "Excluir esta receita?" : "Excluir esta despesa?"}
          mensagem={mensagemExclusao}
          excluindo={excluir.isPending}
          aoCancelar={() => setConfirmando(false)}
          aoConfirmar={() =>
            excluir.mutate(
              { tabela: receita ? "receitas" : "despesas", id: lancamento.id },
              { onSuccess: () => router.push("/resumo"), onSettled: () => setConfirmando(false) },
            )
          }
        />
      )}
    </div>
  );
}
