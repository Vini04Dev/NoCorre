"use client";

import { useId, useState } from "react";
import { CAMPO, CARTAO } from "@/components/exportar/partes";
import { formatarMoeda } from "@/lib/formatar";
import { ROTULO_DESTINO, type Contexto, type Destino, type Grupo, type Item } from "@/lib/importar";

type Props = {
  grupos: Grupo[];
  itens: Item[];
  marcadas: Set<number>;
  ctx: Contexto;
  aoMudar: (grupos: Grupo[]) => void;
};

const DESTINOS: Record<"entra" | "sai", Destino[]> = {
  entra: ["receita", "entrada", "ignorar"],
  sai: ["despesa_corre", "despesa_pessoal", "ignorar"],
};

function SeletorCliente({ valor, ctx, aoMudar, rotulo }: { valor: string; ctx: Contexto; aoMudar: (id: string) => void; rotulo: string }) {
  return (
    <select aria-label={rotulo} value={valor} onChange={(e) => aoMudar(e.target.value)} className={`${CAMPO} ${valor ? "" : "border-pendente"}`}>
      <option value="">Escolha o cliente</option>
      {ctx.clientes.map((c) => (
        <option key={c.id} value={c.id}>
          {c.nome}
        </option>
      ))}
    </select>
  );
}

/**
 * Conferência por grupo: cada categoria do arquivo vira um cartão que diz para
 * onde as linhas vão (receita do corre, outra entrada, despesa do corre ou
 * pessoal) e com que nome. "Ver por descrição" abre o mesmo controle linha a
 * linha agrupada pela descrição (ex.: separar "Gasolina Moto" de "Gasolina Carro").
 */
export function ConferirGrupos({ grupos, itens, marcadas, ctx, aoMudar }: Props) {
  const idLista = useId();
  const [abertos, setAbertos] = useState<Set<string>>(new Set());
  const mudarGrupo = (chave: string, mudar: (g: Grupo) => Grupo) => aoMudar(grupos.map((g) => (g.chave === chave ? mudar(g) : g)));

  return (
    <div className="flex flex-col gap-2.5">
      <datalist id={`${idLista}-despesa`}>
        {ctx.categoriasDespesa.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
      <datalist id={`${idLista}-entrada`}>
        {ctx.tiposEntrada.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
      {grupos.map((grupo) => {
        const todas = grupo.subgrupos.flatMap((s) => s.linhas);
        const linhas = todas.filter((i) => marcadas.has(i));
        const deFora = todas.length - linhas.length;
        const total = linhas.reduce((s, i) => s + itens[i].valor, 0);
        const destinos = new Set(grupo.subgrupos.map((s) => s.destino));
        const unico = destinos.size === 1 ? [...destinos][0] : "";
        const temReceita = destinos.has("receita");
        const semCliente = grupo.subgrupos.filter((s) => s.destino === "receita" && !s.clienteId).reduce((n, s) => n + s.linhas.filter((i) => marcadas.has(i)).length, 0);
        const pedeNome = destinos.has("entrada") || destinos.has("despesa_corre") || destinos.has("despesa_pessoal");
        const aberto = abertos.has(grupo.chave);
        return (
          <div key={grupo.chave} className={`${CARTAO} flex flex-col gap-2.5 text-xs`}>
            <div className="flex items-start justify-between gap-2">
              <div className="flex flex-col">
                <span className="text-[13px] font-bold">{grupo.origem}</span>
                <span className="text-[11px] text-cinza-escuro">
                  {grupo.sentido === "entra" ? "Entrou" : "Saiu"} · {todas.length} {todas.length === 1 ? "linha" : "linhas"}
                  {deFora > 0 && ` · ${deFora} já ${deFora === 1 ? "existe" : "existem"} no app`}
                </span>
              </div>
              <span className={`text-[13px] font-extrabold ${grupo.sentido === "entra" ? "text-positivo" : "text-negativo"}`}>{formatarMoeda(total)}</span>
            </div>

            <label className="flex flex-col gap-1">
              <span className="font-semibold">Vai como</span>
              <select
                value={unico}
                onChange={(e) => {
                  const destino = e.target.value as Destino;
                  mudarGrupo(grupo.chave, (g) => ({ ...g, subgrupos: g.subgrupos.map((s) => ({ ...s, destino })) }));
                }}
                className={CAMPO}
              >
                {!unico && <option value="">Misturado (veja por descrição)</option>}
                {DESTINOS[grupo.sentido].map((d) => (
                  <option key={d} value={d}>
                    {ROTULO_DESTINO[d]}
                  </option>
                ))}
              </select>
            </label>

            {pedeNome && (
              <label className="flex flex-col gap-1">
                <span className="font-semibold">{grupo.sentido === "entra" ? "Tipo de entrada no app" : "Categoria no app"}</span>
                <input
                  value={grupo.nome}
                  maxLength={50}
                  list={`${idLista}-${grupo.sentido === "entra" ? "entrada" : "despesa"}`}
                  onChange={(e) => mudarGrupo(grupo.chave, (g) => ({ ...g, nome: e.target.value }))}
                  className={CAMPO}
                />
              </label>
            )}

            {temReceita && (
              <div className="flex flex-col gap-1">
                <span className="font-semibold">Cliente das receitas</span>
                <SeletorCliente
                  rotulo={`Cliente das receitas de ${grupo.origem}`}
                  valor={grupo.subgrupos.find((s) => s.destino === "receita" && !s.clienteId) ? "" : (grupo.subgrupos.find((s) => s.destino === "receita")?.clienteId ?? "")}
                  ctx={ctx}
                  aoMudar={(id) =>
                    mudarGrupo(grupo.chave, (g) => ({
                      ...g,
                      subgrupos: g.subgrupos.map((s) => (s.destino === "receita" && (!s.clienteId || !id) ? { ...s, clienteId: id } : s)),
                    }))
                  }
                />
                {semCliente > 0 && <span className="text-[11px] text-pendente">{semCliente} sem cliente: escolha um para elas entrarem.</span>}
                <span className="text-[11px] text-cinza-escuro">Quem já tem o cliente pelo nome na descrição continua com ele.</span>
              </div>
            )}

            <button
              type="button"
              aria-expanded={aberto}
              onClick={() => setAbertos((a) => (a.has(grupo.chave) ? new Set([...a].filter((c) => c !== grupo.chave)) : new Set(a).add(grupo.chave)))}
              className="self-start text-[11px] font-bold text-dourado-texto"
            >
              {aberto ? "Fechar" : `Ver por descrição (${grupo.subgrupos.length})`}
            </button>

            {aberto && (
              <ul className="flex flex-col gap-2 border-t border-black/8 pt-2">
                {grupo.subgrupos.map((sub) => {
                  const valor = sub.linhas.filter((i) => marcadas.has(i)).reduce((s, i) => s + itens[i].valor, 0);
                  const mudarSub = (parte: Partial<typeof sub>) =>
                    mudarGrupo(grupo.chave, (g) => ({ ...g, subgrupos: g.subgrupos.map((s) => (s.chave === sub.chave ? { ...s, ...parte } : s)) }));
                  return (
                    <li key={sub.chave} className="flex flex-col gap-1.5 rounded-[10px] bg-cinza-fundo p-2.5">
                      <div className="flex justify-between gap-2">
                        <span className="font-semibold break-words">
                          {sub.texto} <span className="font-normal text-cinza-escuro">×{sub.linhas.length}</span>
                        </span>
                        <span className="shrink-0">{formatarMoeda(valor)}</span>
                      </div>
                      <select
                        aria-label={`Para onde vai ${sub.texto}`}
                        value={sub.destino}
                        onChange={(e) => mudarSub({ destino: e.target.value as Destino })}
                        className={CAMPO}
                      >
                        {DESTINOS[grupo.sentido].map((d) => (
                          <option key={d} value={d}>
                            {ROTULO_DESTINO[d]}
                          </option>
                        ))}
                      </select>
                      {sub.destino === "receita" && (
                        <SeletorCliente rotulo={`Cliente de ${sub.texto}`} valor={sub.clienteId} ctx={ctx} aoMudar={(clienteId) => mudarSub({ clienteId })} />
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        );
      })}
    </div>
  );
}
