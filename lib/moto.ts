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
 * Motos com fotos no app; as outras mostram "Em breve". O modelo vem do texto
 * livre do Perfil ("Honda CG 160 Fan", "Honda CG 150"), por isso a busca é por
 * padrão. As fotos de todas seguem o mesmo enquadramento (950 × 466, mesmos
 * ângulos), então as manchas do mapa de calor servem para todas.
 *
 * `liberado: false` deixa o modelo só na prévia do Painel do sistema, para
 * conferir antes de aparecer para quem tem essa moto.
 */
const MODELOS_COM_FOTOS = [
  { pasta: "/moto/fan160", padrao: /\b(fan|cg\s*-?\s*160)\b/i, liberado: true },
  { pasta: "/moto/titan150", padrao: /\b(titan|cg)\s*-?\s*150\b/i, liberado: true },
];

/** Situação das fotos de um modelo: liberadas, só na prévia do Painel ou ainda sem fotos. */
export function situacaoFotos(modelo: string | null | undefined): "liberado" | "previa" | "sem_fotos" {
  const achado = MODELOS_COM_FOTOS.find((m) => m.padrao.test(modelo ?? ""));
  return !achado ? "sem_fotos" : achado.liberado ? "liberado" : "previa";
}

/** Pasta das fotos da moto, ou null quando o modelo ainda não tem fotos (ou não foi liberado). */
export function fotosDaMoto(modelo: string | null | undefined, previa = false) {
  const achado = MODELOS_COM_FOTOS.find((m) => m.padrao.test(modelo ?? ""));
  return achado && (achado.liberado || previa) ? achado.pasta : null;
}
