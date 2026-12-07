import "server-only";
import { situacaoFotos } from "@/lib/moto";
import { criarClienteAdmin } from "@/lib/supabase/admin";

/** Um modelo (nome + ano) informado no Perfil, com quem tem e se já há fotos. */
export type VeiculoAdmin = {
  veiculo: string;
  ano: number | null;
  pessoas: string[];
  situacao: "liberado" | "previa" | "sem_fotos";
};

/** "honda  cg 160" e "Honda CG 160" são o mesmo nome de veículo. */
const chave = (texto: string) =>
  texto
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

/**
 * Veículos que as pessoas informaram no Perfil, agrupados por nome e ano (as
 * fotos valem só para o modelo e o ano em que foram feitas). Serve para o
 * Painel saber quais motos ainda precisam de fotos (fazer no Figma e cadastrar
 * em MODELOS_COM_FOTOS, lib/moto.ts). Lê com a Secret key; só para o ADM.
 */
export async function buscarVeiculosUsuarios(): Promise<{ veiculos: VeiculoAdmin[]; erro?: string }> {
  const supabase = criarClienteAdmin();
  if (!supabase) return { veiculos: [], erro: "defina SUPABASE_SECRET_KEY no servidor" };
  const { data, error } = await supabase.from("perfis").select("nome, veiculo, ano_veiculo").not("veiculo", "is", null);
  if (error) return { veiculos: [], erro: "aplique a migration 20261209090000_veiculos_admin" };

  const grupos = new Map<string, VeiculoAdmin>();
  for (const p of data) {
    const veiculo = p.veiculo?.trim();
    if (!veiculo) continue;
    const k = `${chave(veiculo)}|${p.ano_veiculo ?? ""}`;
    const g = grupos.get(k) ?? { veiculo, ano: p.ano_veiculo, pessoas: [], situacao: situacaoFotos(veiculo, p.ano_veiculo) };
    g.pessoas.push(p.nome?.trim() || "Sem nome");
    grupos.set(k, g);
  }
  return { veiculos: [...grupos.values()] };
}
