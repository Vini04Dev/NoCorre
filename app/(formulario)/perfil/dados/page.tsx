import type { Metadata } from "next";
import { TelaDados } from "@/components/exportar/TelaDados";

export const metadata: Metadata = { title: "Exportar e importar | No Corre!" };

export default function Pagina() {
  return <TelaDados />;
}
