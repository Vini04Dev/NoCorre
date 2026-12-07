"use client";

import { useCallback, useState } from "react";
import { CARTAO, ICONE, Opcao } from "./partes";
import { Impressao } from "./Impressao";
import { ConvitePro } from "@/components/pro/ConvitePro";
import { AvisoErro } from "@/components/ui/AvisoErro";
import { Botao } from "@/components/ui/Botao";
import { SeletorPeriodoAmplo } from "@/components/ui/SeletorPeriodoAmplo";
import { useCarteiras } from "@/hooks/useCarteiras";
import { buscarPeriodoCompleto } from "@/hooks/useExportacao";
import { useMovimentacoes } from "@/hooks/useMovimentacoes";
import { usePerfil } from "@/hooks/usePerfil";
import { usePlano } from "@/hooks/usePlano";
import { escreverCsv, escreverXlsx } from "@/lib/arquivos/planilha";
import { principalEntre } from "@/lib/carteiras";
import { entregarArquivo, TIPO_CSV, TIPO_JSON, TIPO_XLSX } from "@/lib/compartilhar";
import { gerarCopia } from "@/lib/copia";
import { abasExcel, nomeArquivo, resumir, tabelaExtrato, tabelaRelatorio, type DadosPeriodo } from "@/lib/exportar";
import { intervaloDoPeriodo, nomeDoPeriodo, type FiltroPeriodo } from "@/lib/periodo";
import { criarClienteNavegador } from "@/lib/supabase/cliente";

type Conteudo = "extrato" | "relatorio" | "copia";
type Formato = "pdf" | "xlsx" | "csv";

const CONTEUDOS: { valor: Conteudo; titulo: string; texto: string }[] = [
  { valor: "extrato", titulo: "Extrato", texto: "Receitas, despesas e outras entradas, linha por linha." },
  { valor: "relatorio", titulo: "Relatório", texto: "Resumo do período: recebido, despesas, saldo e por cliente." },
  { valor: "copia", titulo: "Cópia de tudo", texto: "Todos os seus dados, para guardar num lugar seguro." },
];

const FORMATOS: { valor: Formato; titulo: string; texto: string; d: string; pro: boolean }[] = [
  { valor: "csv", titulo: "CSV", texto: "Texto simples. Abre no Excel e em outros apps de finanças.", d: ICONE.csv, pro: false },
  { valor: "xlsx", titulo: "Planilha (Excel)", texto: "Abre no Excel ou no Google Planilhas, já formatada.", d: ICONE.planilha, pro: true },
  { valor: "pdf", titulo: "PDF", texto: "Para mostrar ou imprimir. Bom para comprovar renda.", d: ICONE.pdf, pro: true },
];

/** 2026-12-07 no horário do aparelho (toISOString usaria UTC e viraria o dia à noite). */
const diaLocal = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Período por extenso, com as datas: "01/12/2026 a 31/12/2026". */
function rotuloPeriodo(periodo: FiltroPeriodo) {
  const { inicio, fim } = intervaloDoPeriodo(periodo);
  const dia = (d: Date) => d.toLocaleDateString("pt-BR");
  return `${dia(inicio)} a ${dia(new Date(fim.getTime() - 1))}`;
}

/**
 * Exportar: escolher o que, o período e o formato. Tudo é gerado no aparelho.
 * CSV e cópia de tudo são grátis (os dados são da pessoa); Excel e PDF são do Pro.
 */
export function Exportar() {
  const { ehPro } = usePlano();
  const { data: perfil } = usePerfil();
  const { data: carteiras = [] } = useCarteiras();
  const [conteudo, setConteudo] = useState<Conteudo>("extrato");
  const [periodo, setPeriodo] = useState<FiltroPeriodo>({ tipo: "mes" });
  const [formato, setFormato] = useState<Formato>("csv");
  const [convite, setConvite] = useState(false);
  const [gerando, setGerando] = useState(false);
  const [erro, setErro] = useState<string>();
  const [aviso, setAviso] = useState<string>();
  const [impressao, setImpressao] = useState<{ dados: DadosPeriodo; conteudo: "extrato" | "relatorio"; pedido: number } | null>(null);
  const previa = useMovimentacoes(periodo);
  const copia = conteudo === "copia";

  const nomeCarteira = useCallback(
    (id: string | null) => (carteiras.length > 1 ? ((carteiras.find((c) => c.id === id) ?? principalEntre(carteiras))?.nome ?? "") : ""),
    [carteiras],
  );
  const terminarImpressao = useCallback(() => setImpressao(null), []);

  function escolherFormato(valor: Formato, pro: boolean) {
    if (pro && !ehPro) setConvite(true);
    else setFormato(valor);
  }

  async function exportar() {
    setErro(undefined);
    setAviso(undefined);
    setGerando(true);
    try {
      if (copia) {
        const dados = await gerarCopia(criarClienteNavegador());
        const hoje = diaLocal(new Date());
        await entregarArquivo(nomeArquivo(`copia-${hoje}`, "json"), JSON.stringify(dados), TIPO_JSON);
        setAviso("Cópia gerada. Guarde o arquivo num lugar seguro: ele tem todos os seus dados.");
        return;
      }
      const { inicio, fim } = intervaloDoPeriodo(periodo);
      const dados = await buscarPeriodoCompleto(inicio, fim);
      const rotulo = rotuloPeriodo(periodo);
      const base = `${conteudo}-${diaLocal(inicio)}-a-${diaLocal(new Date(fim.getTime() - 1))}`;
      if (formato === "pdf") {
        setImpressao({ dados, conteudo, pedido: Date.now() });
        return;
      }
      if (formato === "xlsx") {
        await entregarArquivo(nomeArquivo(base, "xlsx"), escreverXlsx(abasExcel(conteudo, dados, rotulo, nomeCarteira)) as BlobPart, TIPO_XLSX);
      } else {
        const tabela = conteudo === "relatorio" ? tabelaRelatorio(resumir(dados), rotulo) : tabelaExtrato(dados, nomeCarteira);
        await entregarArquivo(nomeArquivo(base, "csv"), escreverCsv(tabela), TIPO_CSV);
      }
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível gerar o arquivo.");
    } finally {
      setGerando(false);
    }
  }

  const contagem = previa.data && {
    receitas: previa.data.receitas.length,
    despesas: previa.data.despesas.length,
    entradas: previa.data.entradas.length,
  };

  return (
    <div className="flex flex-col gap-4">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-[13px] font-semibold">O que exportar</legend>
        <div role="radiogroup" aria-label="O que exportar" className="flex flex-col gap-2">
          {CONTEUDOS.map((c) => (
            <Opcao
              key={c.valor}
              ativo={conteudo === c.valor}
              titulo={c.titulo}
              texto={c.texto}
              d={c.valor === "copia" ? ICONE.copia : ICONE.documento}
              aoEscolher={() => setConteudo(c.valor)}
            />
          ))}
        </div>
      </fieldset>

      {!copia && (
        <>
          <div className="flex flex-col gap-2">
            <span className="text-[13px] font-semibold">Período</span>
            <SeletorPeriodoAmplo valor={periodo} aoMudar={setPeriodo} />
          </div>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-[13px] font-semibold">Formato</legend>
            <div role="radiogroup" aria-label="Formato" className="flex flex-col gap-2">
              {FORMATOS.map((f) => (
                <Opcao
                  key={f.valor}
                  ativo={formato === f.valor}
                  titulo={f.titulo}
                  texto={f.texto}
                  d={f.d}
                  travada={f.pro && !ehPro}
                  aoEscolher={() => escolherFormato(f.valor, f.pro)}
                />
              ))}
            </div>
          </fieldset>
        </>
      )}

      <div className={`${CARTAO} flex flex-col gap-1 text-xs`}>
        <p className="font-bold">O arquivo vai ter</p>
        <p className="text-cinza-escuro">
          {copia
            ? "Clientes, categorias, receitas, despesas, outras entradas, carteiras, contas do mês, metas, agenda e moto."
            : !contagem
              ? "Contando os lançamentos..."
              : conteudo === "relatorio"
                ? `Resumo ${nomeDoPeriodo(periodo)} (saldo, recebido por cliente, despesas por categoria) e, abaixo, o extrato.`
                : `${contagem.receitas + contagem.despesas + contagem.entradas} lançamentos ${nomeDoPeriodo(periodo)}: ${contagem.receitas} receitas, ${contagem.despesas} despesas e ${contagem.entradas} outras entradas.`}
        </p>
      </div>

      <AvisoErro mensagem={erro} />
      {aviso && <p className="rounded-[10px] bg-positivo/10 px-3 py-2 text-xs text-positivo">{aviso}</p>}
      <Botao onClick={exportar} disabled={gerando}>
        {gerando ? "Gerando..." : copia ? "Gerar cópia" : formato === "pdf" ? "Gerar PDF" : "Exportar"}
      </Botao>
      <p className="text-center text-[11px] text-cinza-escuro">
        {formato === "pdf" && !copia
          ? 'Abre a impressão do aparelho: escolha "Salvar como PDF".'
          : "No celular, abre o compartilhar (WhatsApp, e-mail, arquivos). No computador, baixa o arquivo."}
      </p>

      {impressao && (
        <Impressao
          // Pedido novo monta de novo: alguns celulares não avisam o fim da impressão (afterprint).
          key={impressao.pedido}
          conteudo={impressao.conteudo}
          dados={impressao.dados}
          periodo={rotuloPeriodo(periodo)}
          nome={perfil?.nome ?? ""}
          nomeCarteira={nomeCarteira}
          aoTerminar={terminarImpressao}
        />
      )}
      {convite && <ConvitePro aoFechar={() => setConvite(false)} />}
    </div>
  );
}
