"use client";

import { useMemo, useRef, useState } from "react";
import { ConferirGrupos } from "./ConferirGrupos";
import { ImportacoesFeitas } from "./ImportacoesFeitas";
import { CAMPO, CARTAO, ICONE, Icone } from "@/components/exportar/partes";
import { AvisoErro } from "@/components/ui/AvisoErro";
import { Botao } from "@/components/ui/Botao";
import { useCategorias } from "@/hooks/useCategorias";
import { useClientes } from "@/hooks/useClientes";
import { chavesExistentes, useGravarImportacao } from "@/hooks/useImportacoes";
import { ehOfx, lerOfx } from "@/lib/arquivos/ofx";
import { dataHoraTexto, decodificarTexto, escreverXlsx, lerCsv, lerXlsx, type Tabela } from "@/lib/arquivos/planilha";
import { CATEGORIAS_PADRAO, TIPOS_ENTRADA, doCorrePadrao } from "@/lib/categorias-padrao";
import { entregarArquivo, TIPO_XLSX } from "@/lib/compartilhar";
import { ehCopia, lerCopia, type CopiaLida } from "@/lib/copia";
import { formatarMoeda } from "@/lib/formatar";
import {
  acharCabecalho,
  agrupar,
  chaveRepetido,
  cortar,
  interpretar,
  mapeamentoCompleto,
  montarRegistros,
  normalizar,
  ROTULO_CAMPO,
  sugerirMapeamento,
  type Campo,
  type Contexto,
  type Grupo,
  type Item,
  type Mapeamento,
} from "@/lib/importar";

/** Teto do arquivo lido no aparelho. */
const LIMITE_BYTES = 5 * 1024 * 1024;

const PASSOS = ["Arquivo", "Colunas", "Conferir", "Pronto"] as const;
type Passo = (typeof PASSOS)[number];

type Fonte =
  | { tipo: "planilha"; nome: string; tabela: Tabela; cabecalho: number }
  | { tipo: "ofx"; nome: string; itens: Item[] }
  | { tipo: "copia"; nome: string; copia: CopiaLida };

const CAMPOS: Campo[] = ["data", "valor", "tipo", "descricao", "categoria", "cliente", "detalhes", "entra", "sai", "ignorar"];

/** Chave do mapeamento salvo: o mesmo cabeçalho (o mesmo app) usa o mesmo mapeamento da última vez. */
const chaveMapa = (cabecalho: string[]) => `nocorre:importar:mapa:${cabecalho.map(normalizar).join("|").slice(0, 300)}`;

async function lerArquivo(arquivo: File): Promise<Fonte> {
  if (arquivo.size > LIMITE_BYTES) throw new Error("Arquivo maior que 5 MB. Exporte um período menor do outro app.");
  const bytes = new Uint8Array(await arquivo.arrayBuffer());
  // Assinaturas: "PK" é zip (.xlsx); D0 CF é o Excel antigo (.xls), que não dá para ler aqui.
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
    const { tabela } = await lerXlsx(bytes);
    return { tipo: "planilha", nome: arquivo.name, tabela, cabecalho: acharCabecalho(tabela) };
  }
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf) throw new Error('Planilha no formato antigo do Excel (.xls). Abra no Excel e salve como ".xlsx" ou CSV.');
  const texto = decodificarTexto(bytes);
  if (ehCopia(texto)) return { tipo: "copia", nome: arquivo.name, copia: lerCopia(texto) };
  if (ehOfx(texto)) {
    const itens = lerOfx(texto).map<Item>((t, i) => ({
      linha: i + 1,
      data: t.data,
      valor: Math.abs(t.valor),
      sentido: t.valor < 0 ? "sai" : "entra",
      descricao: cortar(t.descricao, 200),
      categoria: "",
      detalhes: "",
      idBanco: t.id,
    }));
    if (!itens.length) throw new Error("Não achei transações neste extrato.");
    return { tipo: "ofx", nome: arquivo.name, itens };
  }
  if (/[\u0000-\u0008]/.test(texto.slice(0, 2000))) throw new Error("Formato de arquivo não reconhecido. Use CSV, Excel (.xlsx), OFX ou a cópia do No Corre!.");
  const tabela = lerCsv(texto);
  if (tabela.length < 2) throw new Error("A planilha está vazia ou tem só o cabeçalho.");
  return { tipo: "planilha", nome: arquivo.name, tabela, cabecalho: acharCabecalho(tabela) };
}

/** Exemplo de uma coluna: o primeiro valor preenchido abaixo do cabeçalho. */
function exemplo(tabela: Tabela, inicio: number, coluna: number) {
  for (const linha of tabela.slice(inicio, inicio + 6)) {
    const v = linha[coluna];
    if (v !== null && v !== undefined && String(v).trim()) return v instanceof Date ? dataHoraTexto(v) : String(v).slice(0, 40);
  }
  return "";
}

/**
 * Importar em 4 passos. O arquivo é lido no aparelho e nada é gravado antes do
 * botão "Importar" no passo Conferir. Planilha de qualquer app (CSV ou Excel),
 * extrato do banco (OFX) ou a cópia do próprio No Corre!.
 */
export function Importar() {
  const entrada = useRef<HTMLInputElement>(null);
  const { data: clientes = [] } = useClientes();
  const { data: categorias = [] } = useCategorias();
  const gravar = useGravarImportacao();
  const [passo, setPasso] = useState<Passo>("Arquivo");
  const [lendo, setLendo] = useState(false);
  const [erro, setErro] = useState<string>();
  const [fonte, setFonte] = useState<Fonte | null>(null);
  const [mapeamento, setMapeamento] = useState<Mapeamento>({});
  const [molde, setMolde] = useState<string>();
  const [itens, setItens] = useState<Item[]>([]);
  const [grupos, setGrupos] = useState<Grupo[]>([]);
  const [marcadas, setMarcadas] = useState<Set<number>>(new Set());
  const [repetidos, setRepetidos] = useState<number[]>([]);
  const [copiaMarcadas, setCopiaMarcadas] = useState({ receitas: new Set<number>(), despesas: new Set<number>(), entradas: new Set<number>() });
  const [verRepetidos, setVerRepetidos] = useState(false);
  const [resultado, setResultado] = useState<number>(0);

  const ctx: Contexto = useMemo(() => {
    const nomes = (tipo: "receita" | "despesa") => [...CATEGORIAS_PADRAO[tipo], ...categorias.filter((c) => c.tipo === tipo).map((c) => c.nome)];
    return {
      clientes: clientes.map((c) => ({ id: c.id, nome: c.nome })),
      categoriasReceita: nomes("receita"),
      categoriasDespesa: nomes("despesa"),
      tiposEntrada: TIPOS_ENTRADA,
      doCorre: (nome: string) => doCorrePadrao(nome, categorias),
    };
  }, [clientes, categorias]);

  function recomecar() {
    setPasso("Arquivo");
    setFonte(null);
    setErro(undefined);
    setItens([]);
    setGrupos([]);
    setRepetidos([]);
    gravar.reset();
    if (entrada.current) entrada.current.value = "";
  }

  async function escolherArquivo(arquivo: File | undefined) {
    if (!arquivo) return;
    setErro(undefined);
    setLendo(true);
    try {
      const lida = await lerArquivo(arquivo);
      setFonte(lida);
      if (lida.tipo === "planilha") {
        const cab = (lida.tabela[lida.cabecalho] ?? []).map((c) => String(c ?? ""));
        const salvo = typeof localStorage !== "undefined" ? localStorage.getItem(chaveMapa(cab)) : null;
        const sugestao = sugerirMapeamento(cab);
        setMapeamento(salvo ? (JSON.parse(salvo) as Mapeamento) : sugestao.mapeamento);
        setMolde(sugestao.molde);
        setPasso("Colunas");
      } else if (lida.tipo === "ofx") {
        await prepararConferencia(lida.itens);
      } else {
        await prepararCopia(lida.copia);
      }
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível ler o arquivo.");
    } finally {
      setLendo(false);
    }
  }

  /** Acha os repetidos no banco e deixa marcadas só as linhas novas e válidas. */
  async function prepararConferencia(lista: Item[]) {
    const datas = lista.flatMap((i) => (i.data && !i.erro ? [i.data.getTime()] : []));
    const existentes = datas.length ? await chavesExistentes(new Date(Math.min(...datas)), new Date(Math.max(...datas))) : new Set<string>();
    const rep: number[] = [];
    const marcar = new Set<number>();
    lista.forEach((item, i) => {
      if (item.erro || !item.data) return;
      if (existentes.has(chaveRepetido(item.data, item.valor, item.descricao))) rep.push(i);
      else marcar.add(i);
    });
    setItens(lista);
    setGrupos(agrupar(lista, ctx));
    setRepetidos(rep);
    setMarcadas(marcar);
    setPasso("Conferir");
  }

  async function prepararCopia(copia: CopiaLida) {
    const datas = [...copia.receitas, ...copia.despesas, ...copia.entradas].map((l) => new Date(l.data_hora).getTime());
    const existentes = datas.length ? await chavesExistentes(new Date(Math.min(...datas)), new Date(Math.max(...datas))) : new Set<string>();
    const novas = <T,>(lista: T[], chave: (l: T) => string) => new Set(lista.flatMap((l, i) => (existentes.has(chave(l)) ? [] : [i])));
    setCopiaMarcadas({
      receitas: novas(copia.receitas, (r) => chaveRepetido(new Date(r.data_hora), r.valor_unitario * r.quantidade, r.observacao ?? "")),
      despesas: novas(copia.despesas, (d) => chaveRepetido(new Date(d.data_hora), d.valor_unitario * d.quantidade, d.observacao ?? "")),
      entradas: novas(copia.entradas, (e) => chaveRepetido(new Date(e.data_hora), e.valor, e.descricao)),
    });
    setPasso("Conferir");
  }

  async function confirmarColunas() {
    if (fonte?.tipo !== "planilha") return;
    setErro(undefined);
    setLendo(true);
    try {
      const cab = (fonte.tabela[fonte.cabecalho] ?? []).map((c) => String(c ?? ""));
      localStorage.setItem(chaveMapa(cab), JSON.stringify(mapeamento));
      const lista = interpretar(fonte.tabela, fonte.cabecalho + 1, mapeamento);
      if (!lista.length) throw new Error("Nenhuma linha com dados abaixo do cabeçalho.");
      await prepararConferencia(lista);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível ler as linhas.");
    } finally {
      setLendo(false);
    }
  }

  // Resumo do que vai entrar.
  const registros = fonte && fonte.tipo !== "copia" && passo === "Conferir" ? montarRegistros(itens, grupos, marcadas, ctx) : null;
  const semCliente = grupos.reduce(
    (n, g) => n + g.subgrupos.filter((s) => s.destino === "receita" && !s.clienteId).reduce((m, s) => m + s.linhas.filter((i) => marcadas.has(i)).length, 0),
    0,
  );
  const totalCopia = copiaMarcadas.receitas.size + copiaMarcadas.despesas.size + copiaMarcadas.entradas.size;
  const total = fonte?.tipo === "copia" ? totalCopia : registros ? registros.receitas.length + registros.despesas.length + registros.entradas.length : 0;
  const erros = itens.filter((i) => i.erro);

  async function importar() {
    if (!fonte) return;
    const feito = await gravar.mutateAsync(
      fonte.tipo === "copia" ? { origem: "copia", copia: fonte.copia, marcadas: copiaMarcadas } : { origem: "planilha", registros: registros! },
    );
    setResultado(feito.total);
    setPasso("Pronto");
  }

  async function baixarModelo() {
    const hoje = new Date();
    const modelo = escreverXlsx([
      {
        nome: "Modelo",
        linhas: [
          ["Data", "Tipo", "Categoria", "Descrição", "Cliente", "Valor"],
          [hoje, "Receita", "Entrega", "", "Nome do cliente", 50],
          [hoje, "Despesa", "Combustível", "Gasolina", "", 30],
          [hoje, "Entrada", "Salário", "Salário do mês", "", 1500],
        ],
        moeda: [5],
        larguras: [17, 10, 16, 24, 20, 10],
      },
    ]);
    await entregarArquivo("no-corre-modelo-importacao.xlsx", modelo as BlobPart, TIPO_XLSX);
  }

  const indice = PASSOS.indexOf(passo);
  const cabecalho = fonte?.tipo === "planilha" ? (fonte.tabela[fonte.cabecalho] ?? []).map((c) => String(c ?? "")) : [];

  return (
    <div className="flex flex-col gap-4">
      <ol className="flex items-center gap-1.5" aria-label={`Passo ${indice + 1} de ${PASSOS.length}: ${passo}`}>
        {PASSOS.map((nome, i) => (
          <li key={nome} className="flex flex-1 flex-col gap-1">
            <span className={`h-1.5 rounded-full ${i <= indice ? "bg-marinho" : "bg-cinza-claro"}`} />
            <span className={`text-[10px] ${i === indice ? "font-bold" : "text-cinza-escuro"}`}>{nome}</span>
          </li>
        ))}
      </ol>

      <AvisoErro mensagem={erro ?? gravar.error?.message} />

      {passo === "Arquivo" && (
        <>
          <label className={`${CARTAO} flex cursor-pointer flex-col items-center gap-2 border-dashed text-center text-xs`}>
            <Icone d={ICONE.baixar} />
            <span className="text-[13px] font-bold">{lendo ? "Lendo o arquivo..." : "Escolher arquivo"}</span>
            <span className="text-cinza-escuro">
              Planilha de outro app ou do seu controle (CSV ou Excel .xlsx), extrato do banco (OFX) ou cópia do No Corre!. Até 5 MB.
            </span>
            <span className="text-cinza-escuro">O arquivo é lido no seu aparelho. Nada é gravado antes de você conferir.</span>
            <input
              ref={entrada}
              type="file"
              accept=".csv,.txt,.xlsx,.ofx,.json,text/csv,application/json,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="sr-only"
              disabled={lendo}
              onChange={(e) => escolherArquivo(e.target.files?.[0])}
            />
          </label>
          <button type="button" onClick={baixarModelo} className="text-center text-xs font-bold text-dourado-texto">
            Baixar planilha modelo
          </button>
          <div className={`${CARTAO} flex flex-col gap-1 text-[11px] text-cinza-escuro`}>
            <p className="text-xs font-bold text-marinho">Vindo de outro app?</p>
            <p>
              Procure no app &quot;Exportar&quot; ou &quot;Backup&quot; e escolha Excel ou CSV. O Money Manager já é reconhecido sozinho; nos outros, você diz
              qual coluna é o quê.
            </p>
          </div>
          <ImportacoesFeitas />
        </>
      )}

      {passo === "Colunas" && fonte?.tipo === "planilha" && (
        <>
          <div className={`${CARTAO} flex flex-col gap-1 text-xs`}>
            <p className="font-bold">{molde ? `Reconhecemos o formato do ${molde}.` : "Diga o que é cada coluna."}</p>
            <p className="text-cinza-escuro">
              {fonte.nome} · {fonte.tabela.length - fonte.cabecalho - 1} linhas. Data e valor são obrigatórios. Colunas em &quot;Não usar&quot; ficam de fora.
            </p>
          </div>
          <ul className="flex flex-col gap-2">
            {cabecalho.map((nome, coluna) => (
              <li key={coluna} className={`${CARTAO} flex items-center gap-3 py-2.5 text-xs`}>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate font-semibold">{nome || `Coluna ${coluna + 1}`}</span>
                  <span className="truncate text-[11px] text-cinza-escuro">{exemplo(fonte.tabela, fonte.cabecalho + 1, coluna) || "(vazia)"}</span>
                </span>
                <select
                  aria-label={`O que é a coluna ${nome || coluna + 1}`}
                  value={mapeamento[coluna] ?? "ignorar"}
                  onChange={(e) => {
                    const campo = e.target.value as Campo;
                    // Cada campo vale para uma coluna só: a anterior volta para "Não usar".
                    const novo: Mapeamento = Object.fromEntries(
                      Object.entries(mapeamento).map(([c, v]) => [c, v === campo && campo !== "ignorar" ? "ignorar" : v]),
                    );
                    novo[coluna] = campo;
                    setMapeamento(novo);
                  }}
                  className={`${CAMPO} w-40 shrink-0`}
                >
                  {CAMPOS.map((c) => (
                    <option key={c} value={c}>
                      {ROTULO_CAMPO[c]}
                    </option>
                  ))}
                </select>
              </li>
            ))}
          </ul>
          {!mapeamentoCompleto(mapeamento) && <p className="text-xs text-pendente">Falta dizer qual coluna é a data e qual é o valor.</p>}
          <div className="grid grid-cols-2 gap-2.5">
            <Botao variante="contorno" onClick={recomecar}>
              Voltar
            </Botao>
            <Botao onClick={confirmarColunas} disabled={!mapeamentoCompleto(mapeamento) || lendo}>
              {lendo ? "Lendo..." : "Continuar"}
            </Botao>
          </div>
        </>
      )}

      {passo === "Conferir" && fonte && (
        <>
          <div className={`${CARTAO} grid grid-cols-3 gap-2 text-center text-xs`}>
            {[
              [total, "vão entrar", "text-positivo"],
              [fonte.tipo === "copia" ? "–" : repetidos.length, "talvez repetidos", "text-pendente"],
              [erros.length, "com erro", "text-negativo"],
            ].map(([n, rotulo, cor]) => (
              <div key={rotulo as string}>
                <p className={`text-lg font-extrabold ${cor}`}>{n}</p>
                <p className="text-[11px] text-cinza-escuro">{rotulo}</p>
              </div>
            ))}
          </div>

          {fonte.tipo === "copia" ? (
            <div className={`${CARTAO} flex flex-col gap-1 text-xs`}>
              <p className="font-bold">Cópia de {fonte.copia.exportadoEm ? new Date(fonte.copia.exportadoEm).toLocaleDateString("pt-BR") : "data desconhecida"}</p>
              <p className="text-cinza-escuro">
                {copiaMarcadas.receitas.size} receitas, {copiaMarcadas.despesas.size} despesas e {copiaMarcadas.entradas.size} outras entradas novas. O que já
                existe no app (mesmo dia, valor e descrição) fica de fora. Clientes e categorias que faltarem são criados.
              </p>
            </div>
          ) : (
            <>
              {registros && registros.categoriasNovas.length > 0 && (
                <p className="text-[11px] text-cinza-escuro">
                  Categorias novas que serão criadas: {registros.categoriasNovas.map((c) => c.nome).join(", ")}.
                </p>
              )}
              <ConferirGrupos grupos={grupos} itens={itens} marcadas={marcadas} ctx={ctx} aoMudar={setGrupos} />

              {repetidos.length > 0 && (
                <div className={`${CARTAO} flex flex-col gap-2 text-xs`}>
                  <button type="button" aria-expanded={verRepetidos} onClick={() => setVerRepetidos(!verRepetidos)} className="flex justify-between text-left">
                    <span className="font-bold">Talvez repetidos ({repetidos.length})</span>
                    <span className="text-[11px] font-bold text-dourado-texto">{verRepetidos ? "Fechar" : "Ver"}</span>
                  </button>
                  <p className="text-cinza-escuro">Mesmo dia, valor e descrição de um lançamento que já existe. Ficam de fora; marque os que quiser trazer.</p>
                  {verRepetidos && (
                    <ul className="flex flex-col gap-1">
                      {repetidos.map((i) => (
                        <li key={i}>
                          <label className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={marcadas.has(i)}
                              onChange={(e) => {
                                const novo = new Set(marcadas);
                                if (e.target.checked) novo.add(i);
                                else novo.delete(i);
                                setMarcadas(novo);
                              }}
                            />
                            <span className="flex-1 truncate">
                              {itens[i].data?.toLocaleDateString("pt-BR")} · {itens[i].descricao || itens[i].categoria}
                            </span>
                            <span>{formatarMoeda(itens[i].valor)}</span>
                          </label>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {erros.length > 0 && (
                <div className={`${CARTAO} flex flex-col gap-1 text-xs`}>
                  <p className="font-bold">Com erro ({erros.length}): ficam de fora</p>
                  <ul className="flex flex-col gap-0.5 text-cinza-escuro">
                    {erros.slice(0, 20).map((i) => (
                      <li key={i.linha}>
                        Linha {i.linha}: {i.erro}
                      </li>
                    ))}
                    {erros.length > 20 && <li>e mais {erros.length - 20}.</li>}
                  </ul>
                </div>
              )}
            </>
          )}

          {semCliente > 0 && <p className="text-xs text-pendente">{semCliente} receitas ainda sem cliente. Escolha o cliente ou mande como outra entrada.</p>}
          <div className="grid grid-cols-2 gap-2.5">
            <Botao variante="contorno" onClick={() => (fonte.tipo === "planilha" ? setPasso("Colunas") : recomecar())} disabled={gravar.isPending}>
              Voltar
            </Botao>
            <Botao onClick={importar} disabled={gravar.isPending || total === 0 || semCliente > 0}>
              {gravar.isPending ? "Importando..." : `Importar ${total}`}
            </Botao>
          </div>
        </>
      )}

      {passo === "Pronto" && (
        <div className={`${CARTAO} flex flex-col gap-2 text-xs`}>
          <p className="text-sm font-extrabold text-positivo">
            {resultado} {resultado === 1 ? "lançamento importado" : "lançamentos importados"}
          </p>
          <p className="text-cinza-escuro">Eles já aparecem no Resumo. Importou errado? Dá para desfazer esta importação inteira em Importações feitas.</p>
          <Botao variante="contorno" onClick={recomecar}>
            Importar outro arquivo
          </Botao>
        </div>
      )}
    </div>
  );
}
