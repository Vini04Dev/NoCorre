import Link from "next/link";
import { situacaoFotos } from "@/lib/moto";

export type VeiculoUsuario = { nome: string | null; veiculo: string; ano: number | null };

const CARTAO = "rounded-[14px] border border-black/8 bg-white p-4 shadow-cartao";

const SITUACAO = {
  sem_fotos: { rotulo: "Sem fotos", classe: "bg-pendente/15 text-pendente" },
  previa: { rotulo: "Só na prévia", classe: "bg-dourado-claro text-marinho" },
  liberado: { rotulo: "Com fotos", classe: "bg-positivo/10 text-positivo" },
} as const;

/** "honda  cg 160" e "Honda CG 160" são o mesmo veículo. */
const chave = (texto: string) =>
  texto
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

/**
 * Veículos que as pessoas informaram no Perfil, agrupados pelo nome. Serve para
 * saber quais modelos ainda precisam de fotos na Saúde da moto (fazer no Figma
 * e cadastrar em MODELOS_COM_FOTOS, lib/moto.ts). Os sem fotos vêm primeiro.
 */
export function VeiculosUsuarios({ veiculos, erro }: { veiculos: VeiculoUsuario[]; erro?: string }) {
  const grupos = new Map<string, { veiculo: string; anos: Set<number>; pessoas: string[] }>();
  for (const v of veiculos) {
    const g = grupos.get(chave(v.veiculo)) ?? { veiculo: v.veiculo, anos: new Set<number>(), pessoas: [] };
    if (v.ano) g.anos.add(v.ano);
    g.pessoas.push(v.nome?.trim() || "Sem nome");
    grupos.set(chave(v.veiculo), g);
  }
  const ordem = { sem_fotos: 0, previa: 1, liberado: 2 };
  const lista = [...grupos.values()]
    .map((g) => ({ ...g, situacao: situacaoFotos(g.veiculo) }))
    .sort((a, b) => ordem[a.situacao] - ordem[b.situacao] || b.pessoas.length - a.pessoas.length);
  const semFotos = lista.filter((g) => g.situacao === "sem_fotos").length;

  return (
    <div className={`${CARTAO} flex flex-col gap-2 text-xs`}>
      <p className={erro ? "text-negativo" : "text-cinza-escuro"}>
        {erro
          ? `Não deu para ler os veículos: ${erro}.`
          : lista.length === 0
          ? "Ninguém informou o veículo no Perfil ainda."
          : semFotos > 0
            ? `${semFotos} ${semFotos === 1 ? "modelo precisa" : "modelos precisam"} de fotos para a Saúde da moto.`
            : "Todos os veículos informados já têm fotos."}
      </p>
      <ul className="grid gap-2 lg:grid-cols-2">
        {lista.map((g) => {
          const anos = [...g.anos].sort();
          return (
            <li key={g.veiculo} className="flex items-start justify-between gap-3 rounded-[10px] border border-cinza-claro px-3 py-2.5">
              <span className="flex min-w-0 flex-col">
                <span className="font-semibold break-words">
                  {g.veiculo}
                  {anos.length > 0 && <span className="font-normal text-cinza-escuro"> · {anos.join(", ")}</span>}
                </span>
                <span className="text-[11px] text-cinza-escuro">
                  {g.pessoas.length} {g.pessoas.length === 1 ? "pessoa" : "pessoas"}: {g.pessoas.join(", ")}
                </span>
              </span>
              <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${SITUACAO[g.situacao].classe}`}>{SITUACAO[g.situacao].rotulo}</span>
            </li>
          );
        })}
      </ul>
      {lista.length > 0 && (
        <Link href="/admin/previa/moto" className="self-start text-[11px] font-bold text-dourado-texto">
          Ver os modelos com fotos
        </Link>
      )}
    </div>
  );
}
