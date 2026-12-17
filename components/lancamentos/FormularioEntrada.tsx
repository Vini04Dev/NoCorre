"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { CampoCarteira, campoCarteira } from "@/components/carteiras/CampoCarteira";
import { useCarteiraEmFoco } from "@/hooks/useCarteiraEmFoco";
import { AvisoErro } from "@/components/ui/AvisoErro";
import { TIPOS_ENTRADA } from "@/lib/categorias-padrao";
import { Botao } from "@/components/ui/Botao";
import { CabecalhoTela } from "@/components/ui/CabecalhoTela";
import { CampoMoeda } from "@/components/ui/CampoMoeda";
import { CampoTexto } from "@/components/ui/CampoTexto";
import { ConfirmarExclusao } from "@/components/ui/ConfirmarExclusao";
import { SeletorChips } from "@/components/ui/SeletorChips";
import { useExcluirEntrada, useSalvarEntrada } from "@/hooks/useEntradas";
import { useExcluirLancamento } from "@/hooks/useLancamentos";
import type { Entrada, Receita } from "@/hooks/useMovimentacoes";
import { formatarMoeda } from "@/lib/formatar";
import { camposParaDataHora, dataHoraParaCampos } from "@/lib/data";


/** Exemplo de descrição de cada tipo, genérico (serve para qualquer pessoa). */
const EXEMPLO_DESCRICAO: Record<string, string> = {
  Salário: "Ex.: Salário do mês",
  Bolsa: "Ex.: Bolsa de estudos",
  Benefício: "Ex.: Auxílio do governo",
  "Ajuda da família": "Ex.: Ajuda com as contas",
  Venda: "Ex.: Venda de algo usado",
  Outro: "Ex.: Dinheiro que entrou",
};

type Erros = { descricao?: string; valor?: string; data?: string };

/**
 * Entrada que não é do corre: bolsa, salário, benefício, ajuda, venda de algo.
 * Vai para a carteira, mas não conta como receita do trabalho nem como entrega,
 * e no saldo, mas não é receita do corre: aparece em Recebidos › Pessoais.
 */
export function FormularioEntrada({
  entrada,
  origem,
  dataInicial,
  topo,
}: {
  entrada?: Entrada;
  origem?: Receita;
  dataInicial?: string;
  /** Com `topo` (o "Do corre | Pessoal" da receita nova), a tela vira "Nova receita" e ele faz o papel da explicação. */
  topo?: React.ReactNode;
}) {
  const router = useRouter();
  const salvar = useSalvarEntrada();
  const excluir = useExcluirEntrada();
  const tirarReceita = useExcluirLancamento();
  const [inicio] = useState(() => dataHoraParaCampos(entrada || origem ? new Date((entrada ?? origem)!.data_hora) : new Date()));
  const [tipo, setTipo] = useState(entrada?.tipo ?? TIPOS_ENTRADA[0]);
  const [descricao, setDescricao] = useState(entrada?.descricao ?? origem?.observacao ?? "");
  const [centavos, setCentavos] = useState(Math.round((entrada?.valor ?? origem?.valor_total ?? 0) * 100));
  const [data, setData] = useState(entrada || origem ? inicio.data : (dataInicial ?? inicio.data));
  // undefined = ninguém mexeu (não manda a coluna); null = carteira principal.
  const [carteiraId, setCarteiraId] = useState<string | null | undefined>(
    entrada ? entrada.carteira_id : origem ? origem.carteira_id : undefined,
  );
  // Lançamento novo sem escolha: a carteira marcada no botão de carteira, quando é uma só (à vista no campo Carteira).
  const { carteira: emFoco } = useCarteiraEmFoco();
  const carteiraEfetiva = carteiraId !== undefined ? carteiraId : emFoco?.id;
  const [erros, setErros] = useState<Erros>({});
  const [confirmando, setConfirmando] = useState(false);
  const destino = entrada || origem ? "/resumo" : "/";

  function enviar(evento: React.FormEvent) {
    evento.preventDefault();
    const novos: Erros = {};
    if (centavos <= 0) novos.valor = "Informe o valor que entrou.";
    if (!data) novos.data = "Informe a data.";
    setErros(novos);
    if (Object.keys(novos).length) return;
    salvar.mutate(
      {
        id: entrada?.id,
        dados: {
          tipo,
          descricao: descricao.trim() || tipo,
          valor: centavos / 100,
          data_hora: camposParaDataHora(data, inicio.hora),
          ...campoCarteira(carteiraEfetiva),
        },
      },
      {
        // Movendo uma receita: a entrada é criada primeiro e só então a receita sai,
        // para o valor nunca sumir no meio do caminho.
        onSuccess: () =>
          origem
            ? tirarReceita.mutate({ tabela: "receitas", id: origem.id }, { onSuccess: () => router.push(destino) })
            : router.push(destino),
      },
    );
  }

  if (confirmando && entrada) {
    return (
      <ConfirmarExclusao
        titulo="Excluir esta entrada?"
        mensagem={`"${entrada.descricao}" sai do extrato e do saldo da carteira.`}
        excluindo={excluir.isPending}
        aoCancelar={() => setConfirmando(false)}
        aoConfirmar={() => excluir.mutate(entrada.id, { onSuccess: () => router.push("/resumo") })}
      />
    );
  }

  return (
    <form onSubmit={enviar} noValidate className="flex min-h-dvh flex-col">
      <div className="flex flex-col gap-3 px-5 pt-[calc(env(safe-area-inset-top)+12px)]">
        <CabecalhoTela
          titulo={entrada ? "Editar entrada" : origem ? "Mover para outra entrada" : topo ? "Nova receita" : "Outra entrada"}
          voltarPara={origem ? `/resumo/receita/${origem.id}` : destino}
        />
        {origem ? (
          <p className="-mt-1 rounded-[10px] bg-cinza-fundo px-3 py-2 text-xs text-cinza-escuro">
            Esta receita de <b>{origem.clientes?.nome ?? "cliente"}</b> ({formatarMoeda(origem.valor_total ?? 0)}) vai virar outra
            entrada, na mesma carteira. Ela sai das receitas e das entregas e passa a contar como recebido pessoal.
            {origem.status_pagamento === "pendente" && " Ela estava pendente: a entrada conta como dinheiro que já entrou."}
          </p>
        ) : topo ? (
          topo
        ) : (
          <p className="-mt-1 text-xs text-cinza-escuro">
            Dinheiro que não vem do corre, como salário, bolsa ou ajuda. Entra na carteira e no saldo como recebido pessoal,
            sem contar como entrega.
          </p>
        )}
        <AvisoErro mensagem={salvar.error?.message ?? excluir.error?.message ?? tirarReceita.error?.message} />
        <SeletorChips
          rotulo="De onde veio"
          opcoes={TIPOS_ENTRADA.map((valor) => ({ valor, rotulo: valor }))}
          valor={tipo}
          aoMudar={(valor) => valor && setTipo(valor)}
        />
        <CampoTexto
          rotulo="Descrição"
          opcional
          value={descricao}
          onChange={(e) => setDescricao(e.target.value)}
          maxLength={60}
          placeholder={EXEMPLO_DESCRICAO[tipo] ?? `Ex.: ${tipo}`}
        />
        <div className="grid grid-cols-2 gap-3">
          <CampoMoeda rotulo="Valor" centavos={centavos} aoMudar={setCentavos} erro={erros.valor} />
          <CampoTexto rotulo="Data" type="date" value={data} onChange={(e) => setData(e.target.value)} erro={erros.data} />
        </div>
        <CampoCarteira valor={carteiraEfetiva ?? null} aoMudar={setCarteiraId} />
      </div>

      <div className="sticky bottom-0 mt-auto flex flex-col gap-2 bg-fundo px-5 pt-2.5 pb-[calc(env(safe-area-inset-bottom)+26px)]">
        <Botao type="submit" disabled={salvar.isPending}>
          {salvar.isPending || tirarReceita.isPending ? "Salvando..." : entrada ? "Salvar alterações" : origem ? "Mover para outra entrada" : topo ? "Salvar receita" : "Salvar entrada"}
        </Botao>
        {entrada && (
          <Botao variante="perigo" onClick={() => setConfirmando(true)}>
            Excluir
          </Botao>
        )}
      </div>
    </form>
  );
}
