/**
 * Saúde da moto: itens de manutenção, intervalos sugeridos e cálculo do desgaste.
 *
 * Intervalos sugeridos para uso severo (entrega e mototáxi). O manual da CG 160
 * indica óleo a cada 6.000 km em uso normal; para uso severo a regra é cortar pela
 * metade, então a sugestão é 3.000 km. A pessoa ajusta tudo do jeito que costuma fazer.
 */

export type TipoComponente = "oleo" | "relacao" | "pneu_dianteiro" | "pneu_traseiro" | "freios";

/** Parte da moto que acende no desenho. */
export type ParteDesenho = "motor" | "corrente" | "roda_dianteira" | "roda_traseira" | "freios";

export const COMPONENTES_PADRAO: { tipo: TipoComponente; nome: string; intervalo_km: number; parte: ParteDesenho }[] = [
  { tipo: "oleo", nome: "Óleo do motor", intervalo_km: 3000, parte: "motor" },
  { tipo: "relacao", nome: "Relação (coroa, pinhão e corrente)", intervalo_km: 15000, parte: "corrente" },
  { tipo: "pneu_traseiro", nome: "Pneu traseiro", intervalo_km: 15000, parte: "roda_traseira" },
  { tipo: "pneu_dianteiro", nome: "Pneu dianteiro", intervalo_km: 20000, parte: "roda_dianteira" },
  { tipo: "freios", nome: "Freios (pastilha e lona)", intervalo_km: 10000, parte: "freios" },
];

export function parteDo(tipo: string): ParteDesenho | null {
  return COMPONENTES_PADRAO.find((c) => c.tipo === tipo)?.parte ?? null;
}

export type Situacao = "ok" | "atencao" | "trocar" | "vencido";

/** Calor de uma parte no mapa da moto: situação e quanto do intervalo já rodou (0 a 1+). */
export type CalorParte = { situacao: Situacao; fracao: number };

/** Quanto do intervalo já foi rodado (0 a 1+) e a situação correspondente. */
export function desgaste(kmAtual: number, kmUltimaTroca: number, intervaloKm: number) {
  const rodado = Math.max(0, kmAtual - kmUltimaTroca);
  const fracao = intervaloKm > 0 ? rodado / intervaloKm : 0;
  const situacao: Situacao = fracao >= 1 ? "vencido" : fracao >= 0.9 ? "trocar" : fracao >= 0.7 ? "atencao" : "ok";
  return { rodado, fracao, faltam: intervaloKm - rodado, situacao };
}

/** Cores da situação (verde, amarelo, laranja, vermelho), as mesmas do app. */
export const COR_SITUACAO: Record<Situacao, string> = {
  ok: "#4caf00",
  atencao: "#e0a92e",
  trocar: "#e8590c",
  vencido: "#cc0000",
};

export const ROTULO_SITUACAO: Record<Situacao, string> = {
  ok: "Em dia",
  atencao: "Fique de olho",
  trocar: "Trocar logo",
  vencido: "Passou da hora",
};

export function formatarKm(km: number) {
  return `${Math.round(km).toLocaleString("pt-BR")} km`;
}

/**
 * Motos com fotos no app; as outras mostram "Em breve". Cada conjunto de fotos
 * vale só para o modelo E o ano em que foi feito: moto de outro ano (ou de
 * outra versão, como Titan no lugar da Fan) pode ter outra cor, outro tanque e
 * outras peças, então nunca recebe fotos de outra. Sem ano no Perfil, sem fotos.
 *
 * O modelo vem do texto livre do Perfil, por isso a busca é por padrão, com as
 * versões que não batem excluídas. As fotos seguem o mesmo enquadramento
 * (950 × 466, mesmos ângulos), então as manchas do mapa de calor servem para todas.
 *
 * `liberado: false` deixa o modelo só na prévia do Painel do sistema, para
 * conferir antes de aparecer para quem tem essa moto.
 */
const MODELOS_COM_FOTOS = [
  { pasta: "/moto/fan160", padrao: /\b(fan|cg)\s*-?\s*160\b/i, exceto: /\b(titan|start|cargo|bros)\b/i, anos: [2026], liberado: true },
  { pasta: "/moto/fan160-2024", padrao: /\b(fan|cg)\s*-?\s*160\b/i, exceto: /\b(titan|start|cargo|bros)\b/i, anos: [2024], liberado: false },
  { pasta: "/moto/titan150", padrao: /\b(titan|cg)\s*-?\s*150\b/i, exceto: /\b(fan|start|sport|job|cargo|ks|esd)\b/i, anos: [2006], liberado: true },
];

function modeloComFotos(modelo: string | null | undefined, ano: number | null | undefined) {
  const texto = modelo ?? "";
  if (!ano) return undefined;
  return MODELOS_COM_FOTOS.find((m) => m.padrao.test(texto) && !m.exceto.test(texto) && m.anos.includes(ano));
}

/** Situação das fotos de um modelo e ano: liberadas, só na prévia do Painel ou ainda sem fotos. */
export function situacaoFotos(modelo: string | null | undefined, ano: number | null | undefined): "liberado" | "previa" | "sem_fotos" {
  const achado = modeloComFotos(modelo, ano);
  return !achado ? "sem_fotos" : achado.liberado ? "liberado" : "previa";
}

/** Pasta das fotos da moto, ou null quando o modelo e ano ainda não têm fotos (ou não foram liberados). */
export function fotosDaMoto(modelo: string | null | undefined, ano: number | null | undefined, previa = false) {
  const achado = modeloComFotos(modelo, ano);
  return achado && (achado.liberado || previa) ? achado.pasta : null;
}
