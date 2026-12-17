import type { Metadata } from "next";
import { dataDaUrl } from "@/lib/data";
import { LancarReceita } from "@/components/lancamentos/LancarReceita";

export const metadata: Metadata = { title: "Nova receita | No Corre!" };

export default async function Pagina({ searchParams }: PageProps<"/novo/receita">) {
  const { data } = await searchParams;
  return <LancarReceita dataInicial={dataDaUrl(data)} />;
}
