import type { Metadata } from "next";
import { dataDaUrl } from "@/lib/data";
import { LancarReceita } from "@/components/lancamentos/LancarReceita";
import { MoverParaEntrada } from "@/components/lancamentos/MoverParaEntrada";

export const metadata: Metadata = { title: "Nova receita | No Corre!" };

export default async function Pagina({ searchParams }: PageProps<"/novo/entrada">) {
  // ?de=<receita>: transforma uma receita lançada como entrega em outra entrada.
  const { de, data } = await searchParams;
  if (typeof de === "string") return <MoverParaEntrada receitaId={de} />;
  // Sem ?de, é a receita nova já em Pessoal (links antigos para "Outra entrada" caem aqui).
  return <LancarReceita dataInicial={dataDaUrl(data)} inicial="pessoal" />;
}
