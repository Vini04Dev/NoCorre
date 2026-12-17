/**
 * Histórico do odômetro: quanto a moto rodou entre uma leitura e outra e em
 * cada período (semana, mês), a partir das leituras de `moto_quilometragem`.
 *
 * A pessoa não atualiza o odômetro todo dia: às vezes informa na segunda o que
 * rodou no fim de semana. Por isso os km de um trecho (de uma leitura até a
 * seguinte) são espalhados por igual no tempo entre as duas. Um trecho que
 * começa na sexta e termina na segunda conta uma parte na semana passada e
 * outra nesta, em vez de cair inteiro no dia em que foi digitado. Depois da
 * última leitura não há como saber, então esse tempo não entra na conta.
 */

export type Leitura = { id: string; km: number; registrado_em: string };

/** Uma leitura com o que mudou desde a anterior (null na primeira de todas). */
export type Trecho = {
  leitura: Leitura;
  rodado: number | null;
  dias: number | null;
};

const DIA_MS = 24 * 60 * 60 * 1000;

function emOrdem(leituras: Leitura[]) {
  return [...leituras].sort((a, b) => Date.parse(a.registrado_em) - Date.parse(b.registrado_em));
}

/** Leituras da mais nova para a mais antiga, cada uma com os km e os dias desde a anterior. */
export function trechosDoOdometro(leituras: Leitura[]): Trecho[] {
  const ordem = emOrdem(leituras);
  return ordem
    .map((leitura, i) => {
      const anterior = ordem[i - 1];
      if (!anterior) return { leitura, rodado: null, dias: null };
      return {
        leitura,
        rodado: leitura.km - anterior.km,
        dias: (Date.parse(leitura.registrado_em) - Date.parse(anterior.registrado_em)) / DIA_MS,
      };
    })
    .reverse();
}

/** Km rodados no intervalo [inicio, fim), espalhando cada trecho pelo tempo que ele cobre. */
export function rodadoEntre(leituras: Leitura[], inicio: Date, fim: Date) {
  const ordem = emOrdem(leituras);
  const de = inicio.getTime();
  const ate = fim.getTime();
  let total = 0;
  for (let i = 1; i < ordem.length; i++) {
    const a = Date.parse(ordem[i - 1].registrado_em);
    const b = Date.parse(ordem[i].registrado_em);
    const rodado = ordem[i].km - ordem[i - 1].km;
    if (rodado <= 0) continue;
    if (b === a) {
      // Duas leituras no mesmo instante: o trecho inteiro cai nesse momento.
      if (b >= de && b < ate) total += rodado;
      continue;
    }
    const sobreposto = Math.min(b, ate) - Math.max(a, de);
    if (sobreposto > 0) total += (rodado * sobreposto) / (b - a);
  }
  return Math.round(total);
}

/** Quantos dias do intervalo têm leitura antes e depois (só esse tempo dá para medir). */
function diasMedidos(leituras: Leitura[], inicio: Date, fim: Date) {
  if (leituras.length < 2) return 0;
  const ordem = emOrdem(leituras);
  const primeira = Date.parse(ordem[0].registrado_em);
  const ultima = Date.parse(ordem[ordem.length - 1].registrado_em);
  return Math.max(0, Math.min(ultima, fim.getTime()) - Math.max(primeira, inicio.getTime())) / DIA_MS;
}

/**
 * Média de km por dia nos últimos 30 dias, contando só o tempo entre a primeira
 * e a última leitura desse período. Com menos de 1 dia medido, ainda não dá
 * para dizer (null).
 */
export function mediaPorDia(leituras: Leitura[], agora = new Date()) {
  const inicio = new Date(agora.getTime() - 30 * DIA_MS);
  const dias = diasMedidos(leituras, inicio, agora);
  if (dias < 1) return null;
  return Math.round(rodadoEntre(leituras, inicio, agora) / dias);
}

/**
 * Entre que valores uma leitura pode ser corrigida sem o odômetro "voltar":
 * não pode ficar abaixo da anterior nem acima da seguinte.
 */
export function limitesDaLeitura(leituras: Leitura[], id: string) {
  const ordem = emOrdem(leituras);
  const i = ordem.findIndex((l) => l.id === id);
  return { minimo: ordem[i - 1]?.km ?? 0, maximo: ordem[i + 1]?.km ?? null };
}

const NOMES_MES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

/** Um mês do histórico: as leituras dele (mais nova primeiro) e quanto rodou no mês. */
export type MesDoHistorico = { chave: string; nome: string; trechos: Trecho[]; rodado: number };

/**
 * Leituras agrupadas por mês, do mais recente para o mais antigo. O total do
 * mês usa a mesma divisão por dias de `rodadoEntre`, então bate com o "Rodou
 * neste mês". Só entram meses com alguma leitura; o ano aparece quando não é o atual.
 */
export function historicoPorMes(leituras: Leitura[], agora = new Date()): MesDoHistorico[] {
  const meses = new Map<string, MesDoHistorico>();
  for (const trecho of trechosDoOdometro(leituras)) {
    const d = new Date(trecho.leitura.registrado_em);
    const chave = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    let mes = meses.get(chave);
    if (!mes) {
      const rodado = rodadoEntre(leituras, new Date(d.getFullYear(), d.getMonth(), 1), new Date(d.getFullYear(), d.getMonth() + 1, 1));
      const nome = NOMES_MES[d.getMonth()] + (d.getFullYear() === agora.getFullYear() ? "" : ` de ${d.getFullYear()}`);
      mes = { chave, nome, trechos: [], rodado };
      meses.set(chave, mes);
    }
    mes.trechos.push(trecho);
  }
  return [...meses.values()];
}

/**
 * Até onde as leituras cobrem o intervalo: precisa de uma leitura antes (ou no
 * começo) e outra depois. `ate` é a última leitura quando ela cai antes do fim
 * (a conta vale só até ali); null quando cobre tudo. Sem cobertura, `medido` é false.
 */
export function coberturaDoOdometro(leituras: Leitura[], inicio: Date, fim: Date) {
  const tempos = leituras.map((l) => Date.parse(l.registrado_em)).sort((a, b) => a - b);
  const temAntes = tempos.some((t) => t <= inicio.getTime());
  const dentroOuDepois = tempos.filter((t) => t > inicio.getTime());
  if (!dentroOuDepois.length || (!temAntes && dentroOuDepois.length < 2)) return { medido: false, ate: null };
  const ultima = dentroOuDepois[dentroOuDepois.length - 1];
  return { medido: true, ate: ultima < fim.getTime() ? new Date(ultima) : null };
}
