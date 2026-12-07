"use client";

import { useId, useMemo, useState } from "react";
import { CAMPO, CARTAO } from "@/components/exportar/partes";
import { Botao } from "@/components/ui/Botao";
import { dataHoraTexto, type Tabela } from "@/lib/arquivos/planilha";
import { formatarMoeda } from "@/lib/formatar";
import { interpretar, mapeamentoCompleto, type Campo, type Mapeamento } from "@/lib/importar";

type Props = {
  nome: string;
  tabela: Tabela;
  cabecalho: number;
  mapeamento: Mapeamento;
  molde?: string;
  lendo: boolean;
  aoMudar: (m: Mapeamento) => void;
  aoVoltar: () => void;
  aoContinuar: () => void;
};

type Pergunta = { campo: Campo; titulo: string; ajuda: string; obrigatoria?: boolean };

const PRINCIPAIS: Pergunta[] = [
  { campo: "data", titulo: "Data", ajuda: "O dia de cada lançamento.", obrigatoria: true },
  { campo: "valor", titulo: "Valor", ajuda: "Quanto foi, em reais.", obrigatoria: true },
  { campo: "tipo", titulo: "Receita ou despesa", ajuda: "A coluna que diz se o dinheiro entrou ou saiu. Se não tiver, valor negativo conta como despesa." },
  { campo: "categoria", titulo: "Categoria", ajuda: "Ex.: Combustível, Alimentação, Salário." },
  { campo: "descricao", titulo: "Descrição", ajuda: "Ex.: Gasolina, nome da loja ou do cliente." },
];

const OUTRAS: Pergunta[] = [
  { campo: "cliente", titulo: "Cliente", ajuda: "Para quem você fez a entrega, se a planilha tiver." },
  { campo: "detalhes", titulo: "Observação", ajuda: "Algum comentário a mais." },
  { campo: "entra", titulo: "Valor que entrou", ajuda: "Só se a planilha separa o que entrou e o que saiu em duas colunas." },
  { campo: "sai", titulo: "Valor que saiu", ajuda: "A outra coluna, do que saiu." },
];

/** Primeiro valor preenchido da coluna, para a pessoa reconhecer qual é. */
function exemplo(tabela: Tabela, inicio: number, coluna: number) {
  for (const linha of tabela.slice(inicio, inicio + 6)) {
    const v = linha[coluna];
    if (v !== null && v !== undefined && String(v).trim()) return v instanceof Date ? dataHoraTexto(v) : String(v).slice(0, 30);
  }
  return "";
}

/**
 * Passo "Colunas" do importar. Em vez de listar todas as colunas do arquivo,
 * pergunta onde está cada informação que o app precisa e mostra, logo abaixo,
 * as primeiras linhas como o app entendeu: se estiverem certas, é só continuar.
 */
export function EscolherColunas({ nome, tabela, cabecalho, mapeamento, molde, lendo, aoMudar, aoVoltar, aoContinuar }: Props) {
  const id = useId();
  const [ajustar, setAjustar] = useState(!molde);
  const [maisOpcoes, setMaisOpcoes] = useState(() => OUTRAS.some((p) => Object.values(mapeamento).includes(p.campo)));
  const inicio = cabecalho + 1;
  const colunas = (tabela[cabecalho] ?? []).map((c, i) => {
    const titulo = String(c ?? "").trim() || `Coluna ${i + 1}`;
    const ex = exemplo(tabela, inicio, i);
    return { i, rotulo: ex ? `${titulo} (ex.: ${ex})` : titulo };
  });
  const linhas = Math.max(0, tabela.length - inicio);
  const completo = mapeamentoCompleto(mapeamento);
  const previa = useMemo(() => (completo ? interpretar(tabela.slice(0, inicio + 4), inicio, mapeamento).slice(0, 3) : []), [completo, tabela, inicio, mapeamento]);

  const colunaDe = (campo: Campo) => Object.entries(mapeamento).find(([, c]) => c === campo)?.[0] ?? "";
  function escolher(campo: Campo, coluna: string) {
    // Cada informação vem de uma coluna só, e cada coluna responde a uma pergunta só.
    const novo: Mapeamento = Object.fromEntries(Object.entries(mapeamento).map(([c, v]) => [c, v === campo ? "ignorar" : v]));
    if (coluna !== "") novo[Number(coluna)] = campo;
    aoMudar(novo);
  }

  const seletor = (p: Pergunta) => (
    <label key={p.campo} className="flex flex-col gap-1">
      <span className="text-xs font-semibold">
        {p.titulo} {p.obrigatoria ? <span className="text-negativo">*</span> : <span className="font-normal text-cinza-escuro">(se tiver)</span>}
      </span>
      <select
        id={`${id}-${p.campo}`}
        value={colunaDe(p.campo)}
        onChange={(e) => escolher(p.campo, e.target.value)}
        className={`${CAMPO} ${p.obrigatoria && !colunaDe(p.campo) ? "border-pendente" : ""}`}
      >
        <option value="">{p.obrigatoria ? "Escolha a coluna" : "Não tem"}</option>
        {colunas.map((c) => (
          <option key={c.i} value={c.i}>
            {c.rotulo}
          </option>
        ))}
      </select>
      <span className="text-[11px] text-cinza-escuro">{p.ajuda}</span>
    </label>
  );

  return (
    <>
      <div className={`${CARTAO} flex flex-col gap-1 text-xs`}>
        <p className="text-[13px] font-bold">{molde ? `Arquivo do ${molde} reconhecido` : "Onde está cada informação?"}</p>
        <p className="text-cinza-escuro">
          {molde
            ? "Veja abaixo se as primeiras linhas aparecem certas. Se sim, toque em Continuar."
            : "Para cada item, escolha a coluna da sua planilha que tem essa informação. Só data e valor são obrigatórios."}
        </p>
        <p className="text-[11px] text-cinza-escuro">
          {nome} · {linhas} {linhas === 1 ? "linha" : "linhas"}
        </p>
      </div>

      <section className={`${CARTAO} flex flex-col gap-2 text-xs`} aria-live="polite">
        <p className="font-bold">Como o app entendeu</p>
        {!completo ? (
          <p className="text-pendente">Escolha as colunas de data e valor para ver as primeiras linhas.</p>
        ) : previa.length === 0 ? (
          <p className="text-pendente">Não achei linhas com dados. Confira as colunas.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-black/8">
            {previa.map((item) => (
              <li key={item.linha} className="flex items-center justify-between gap-3 py-1.5">
                <span className="flex min-w-0 flex-col">
                  <span className="truncate font-semibold">{[item.categoria, item.descricao].filter(Boolean).join(" · ") || "Sem descrição"}</span>
                  <span className={`text-[11px] ${item.erro ? "text-pendente" : "text-cinza-escuro"}`}>
                    {item.erro ?? item.data?.toLocaleDateString("pt-BR")}
                  </span>
                </span>
                {!item.erro && (
                  <span className={`shrink-0 font-bold ${item.sentido === "entra" ? "text-positivo" : "text-negativo"}`}>
                    {item.sentido === "entra" ? "+ " : "- "}
                    {formatarMoeda(item.valor)}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {ajustar ? (
        <div className={`${CARTAO} flex flex-col gap-3`}>
          {PRINCIPAIS.map(seletor)}
          <button
            type="button"
            aria-expanded={maisOpcoes}
            onClick={() => setMaisOpcoes((v) => !v)}
            className="self-start text-[11px] font-bold text-dourado-texto"
          >
            {maisOpcoes ? "Menos opções" : "Mais opções (cliente, observação, valor em duas colunas)"}
          </button>
          {maisOpcoes && OUTRAS.map(seletor)}
        </div>
      ) : (
        <button type="button" onClick={() => setAjustar(true)} className="self-center text-xs font-bold text-dourado-texto">
          Alguma coisa errada? Ajustar colunas
        </button>
      )}

      <div className="grid grid-cols-2 gap-2.5">
        <Botao variante="contorno" onClick={aoVoltar}>
          Voltar
        </Botao>
        <Botao onClick={aoContinuar} disabled={!completo || lendo}>
          {lendo ? "Lendo..." : "Continuar"}
        </Botao>
      </div>
    </>
  );
}
