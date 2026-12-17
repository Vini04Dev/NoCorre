"use client";

import { useId, useState } from "react";
import { useCategorias } from "@/hooks/useCategorias";
import { useClientes } from "@/hooks/useClientes";
import { useDescricoesDespesa } from "@/hooks/useDescricoesDespesa";
import { CATEGORIAS_PADRAO, TIPOS_ENTRADA, type TipoCategoria } from "@/lib/categorias-padrao";
import { sugestoesDaBusca, type Filtros, type Sugestao } from "@/lib/filtros";

type Props = {
  filtros: Filtros;
  aoMudar: (filtros: Filtros) => void;
};

const ROTULO_FORMA: Record<string, string> = { pix: "Pix", dinheiro: "Dinheiro" };
const ROTULO_SITUACAO: Record<string, string> = { pago: "Pago", pendente: "Pendente" };
const ROTULO_GASTO: Record<string, string> = { corre: "Do corre", pessoal: "Pessoal" };

function Lupa() {
  return (
    <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" className="shrink-0">
      <circle cx="11" cy="11" r="6.5" stroke="currentColor" strokeWidth="2" />
      <path d="M16 16l4.5 4.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Busca do Resumo. Enquanto a pessoa digita, a lista já filtra pelo texto
 * (categoria, cliente, descrição ou observação) e aparecem sugestões do que
 * existe: categorias de receita, de despesa e de outra entrada, clientes e
 * descrições já usadas. Tocar numa categoria ou num cliente vira filtro (e a
 * busca limpa); numa descrição, vira o texto buscado. Os filtros ligados
 * aparecem logo abaixo, cada um com um X para tirar.
 */
export function BuscaResumo({ filtros, aoMudar }: Props) {
  const id = useId();
  const idLista = `${id}-sugestoes`;
  const { data: categorias = [] } = useCategorias();
  const { data: clientes = [] } = useClientes();
  const { data: descricoes } = useDescricoesDespesa();
  const [aberto, setAberto] = useState(false);
  const [destaque, setDestaque] = useState(-1);
  const texto = filtros.busca ?? "";

  const nomes = (tipo: TipoCategoria) => [
    ...CATEGORIAS_PADRAO[tipo],
    ...categorias.filter((c) => c.tipo === tipo).map((c) => c.nome),
  ];
  const sugestoes = aberto
    ? sugestoesDaBusca(
        texto,
        {
          receita: nomes("receita"),
          despesa: nomes("despesa"),
          entrada: TIPOS_ENTRADA,
          clientes,
          descricoes: descricoes?.descricoes ?? [],
        },
        filtros,
      )
    : [];
  const mostrar = sugestoes.length > 0;

  function escolher(sugestao: Sugestao) {
    if (sugestao.tipo === "categoria") aoMudar({ ...filtros, categorias: [...filtros.categorias, sugestao.valor], busca: "" });
    else if (sugestao.tipo === "cliente") aoMudar({ ...filtros, clienteId: sugestao.valor, busca: "" });
    else aoMudar({ ...filtros, busca: sugestao.valor });
    setAberto(false);
    setDestaque(-1);
  }

  function aoTeclar(evento: React.KeyboardEvent<HTMLInputElement>) {
    if (!mostrar) return;
    if (evento.key === "ArrowDown" || evento.key === "ArrowUp") {
      evento.preventDefault();
      const passo = evento.key === "ArrowDown" ? 1 : -1;
      setDestaque((atual) => (atual + passo + sugestoes.length) % sugestoes.length);
    } else if (evento.key === "Enter" && destaque >= 0) {
      evento.preventDefault();
      escolher(sugestoes[destaque]);
    } else if (evento.key === "Escape") {
      setAberto(false);
    }
  }

  // Filtros ligados, cada um com o que tirar ao tocar no X.
  const nomeCliente = clientes.find((c) => c.id === filtros.clienteId)?.nome;
  const ativos: { chave: string; rotulo: string; tirar: Partial<Filtros> }[] = [
    ...filtros.categorias.map((c) => ({
      chave: `cat-${c}`,
      rotulo: c,
      tirar: { categorias: filtros.categorias.filter((x) => x !== c) },
    })),
    ...(filtros.clienteId ? [{ chave: "cliente", rotulo: nomeCliente ?? "Cliente", tirar: { clienteId: "" } }] : []),
    ...(filtros.gastos ?? []).map((g) => ({
      chave: `gasto-${g}`,
      rotulo: `Despesa: ${ROTULO_GASTO[g].toLowerCase()}`,
      tirar: { gastos: (filtros.gastos ?? []).filter((x) => x !== g) },
    })),
    ...(filtros.recebidos ?? []).map((r) => ({
      chave: `recebido-${r}`,
      rotulo: `Recebido: ${ROTULO_GASTO[r].toLowerCase()}`,
      tirar: { recebidos: (filtros.recebidos ?? []).filter((x) => x !== r) },
    })),
    ...filtros.formas.map((f) => ({
      chave: `forma-${f}`,
      rotulo: ROTULO_FORMA[f],
      tirar: { formas: filtros.formas.filter((x) => x !== f) },
    })),
    ...filtros.situacoes.map((s) => ({
      chave: `sit-${s}`,
      rotulo: ROTULO_SITUACAO[s],
      tirar: { situacoes: filtros.situacoes.filter((x) => x !== s) },
    })),
  ];

  return (
    <div className="flex flex-col gap-2">
      <div className="relative">
        <label className="flex items-center gap-2 rounded-[10px] border border-cinza-claro bg-white px-[14px] py-[10px] text-cinza-escuro focus-within:border-dourado">
          <Lupa />
          <input
            id={id}
            type="search"
            role="combobox"
            aria-label="Buscar no extrato"
            aria-expanded={mostrar}
            aria-controls={idLista}
            aria-autocomplete="list"
            aria-activedescendant={mostrar && destaque >= 0 ? `${idLista}-${destaque}` : undefined}
            autoComplete="off"
            value={texto}
            maxLength={60}
            placeholder="Buscar categoria, cliente ou descrição"
            onChange={(evento) => {
              aoMudar({ ...filtros, busca: evento.target.value });
              setAberto(true);
              setDestaque(-1);
            }}
            onFocus={() => setAberto(true)}
            onBlur={() => setAberto(false)}
            onKeyDown={aoTeclar}
            className="min-w-0 flex-1 bg-transparent text-[13px] text-marinho outline-none placeholder:text-cinza-escuro"
          />
        </label>
        {mostrar && (
          <ul
            id={idLista}
            role="listbox"
            aria-label="Sugestões de busca"
            className="absolute inset-x-0 top-full z-20 mt-1 overflow-hidden rounded-[10px] border border-cinza-claro bg-white py-1 shadow-cartao"
          >
            {sugestoes.map((sugestao, indice) => (
              <li
                key={`${sugestao.grupo}-${sugestao.valor}`}
                id={`${idLista}-${indice}`}
                role="option"
                aria-selected={indice === destaque}
                // mousedown (e não click) para escolher antes do blur fechar a lista.
                onMouseDown={(evento) => {
                  evento.preventDefault();
                  escolher(sugestao);
                }}
                onMouseEnter={() => setDestaque(indice)}
                className={`flex cursor-pointer items-center justify-between gap-3 px-[14px] py-2.5 text-[13px] ${
                  indice === destaque ? "bg-dourado-claro/35" : ""
                }`}
              >
                <span className="truncate">{sugestao.tipo === "cliente" ? sugestao.rotulo : sugestao.valor}</span>
                <span className="shrink-0 text-[11px] text-cinza-escuro">{sugestao.grupo}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {ativos.length > 0 && (
        <ul aria-label="Filtros ligados" className="flex flex-wrap gap-1.5">
          {ativos.map((ativo) => (
            <li key={ativo.chave}>
              <button
                type="button"
                onClick={() => aoMudar({ ...filtros, ...ativo.tirar })}
                aria-label={`Tirar o filtro ${ativo.rotulo}`}
                className="flex items-center gap-1.5 rounded-full border border-marinho/25 bg-marinho/6 py-1 pr-2 pl-3 text-xs font-medium"
              >
                {ativo.rotulo}
                <svg aria-hidden width="10" height="10" viewBox="0 0 10 10" fill="none">
                  <path d="M2 2l6 6M8 2L2 8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                </svg>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
