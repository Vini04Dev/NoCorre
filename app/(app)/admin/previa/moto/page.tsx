import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CarrosselMoto } from "@/components/moto/CarrosselMoto";
import { PrimeiraVisitaMoto } from "@/components/moto/ConfigurarMoto";
import { EmBreve } from "@/components/moto/EmBreveMoto";
import { CabecalhoTela } from "@/components/ui/CabecalhoTela";
import { FaixaArrastavel } from "@/components/ui/FaixaArrastavel";
import { ehAdmin } from "@/lib/admin-servidor";
import { COR_SITUACAO, fotosDaMoto, ROTULO_SITUACAO, type Situacao } from "@/lib/moto";
import { buscarVeiculosUsuarios } from "@/lib/veiculos-admin";

export const metadata: Metadata = { title: "Prévia: Saúde da moto | No Corre!" };

/** Modelos para conferir na prévia, inclusive os ainda não liberados. */
const MODELOS = {
  fan160: { veiculo: "Honda CG 160 Fan", ano: 2026 },
  fan160_2024: { veiculo: "Honda CG 160 Fan", ano: 2024 },
  titan150: { veiculo: "Honda CG Titan 150", ano: 2006 },
} as const;
type Modelo = keyof typeof MODELOS;

/**
 * Prévia da Saúde da moto, aberta pelo Painel do sistema, sem salvar nada. Só
 * para o ADM. `?modelo=` escolhe a moto (inclusive modelo ainda não liberado
 * para quem usa) e `?tela=primeira` abre a primeira visita (odômetro e estado
 * das peças); sem ele, mostra a moto com um mapa de calor de exemplo.
 *
 * Também lista as motos que as pessoas informaram no Perfil e ainda não têm
 * fotos ("A fazer (Figma)"), com quem tem cada uma: `?veiculo=&ano=` abre uma delas.
 */
export default async function PreviaMoto({ searchParams }: { searchParams: Promise<{ modelo?: string; tela?: string; veiculo?: string; ano?: string }> }) {
  if (!(await ehAdmin())) notFound();
  const parametros = await searchParams;
  const { veiculos, erro } = await buscarVeiculosUsuarios();
  const aFazer = veiculos.filter((v) => v.situacao === "sem_fotos").sort((a, b) => b.pessoas.length - a.pessoas.length);
  const escolhido = parametros.veiculo ? aFazer.find((v) => v.veiculo === parametros.veiculo && String(v.ano ?? "") === (parametros.ano ?? "")) : undefined;
  const modelo: Modelo = parametros.modelo && Object.hasOwn(MODELOS, parametros.modelo) ? (parametros.modelo as Modelo) : "fan160";
  const { veiculo, ano } = MODELOS[modelo];
  const pasta = fotosDaMoto(veiculo, ano, true);
  // Quem tem a moto destas fotos (mesmo modelo e ano).
  const quemTem = veiculos.filter((v) => fotosDaMoto(v.veiculo, v.ano, true) === pasta).flatMap((v) => v.pessoas);
  const chip = (ativo: boolean) => `shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold ${ativo ? "bg-marinho text-white" : "border border-cinza-claro"}`;

  return (
    <main className="flex flex-col gap-4 px-[17px] pt-[calc(env(safe-area-inset-top)+12px)] pb-6 lg:max-w-3xl lg:px-0 lg:pt-2">
      <CabecalhoTela titulo="Saúde da moto" voltarPara="/admin" tituloGrande />
      {parametros.tela === "primeira" ? (
        <PrimeiraVisitaMoto veiculo={veiculo} ano={ano} previa />
      ) : (
        <>
          <FaixaArrastavel rotulo="Modelo" className="-mx-[17px] px-[17px] pb-1 lg:mx-0 lg:px-0">
            {(Object.keys(MODELOS) as Modelo[]).map((m) => (
              <Link key={m} href={`/admin/previa/moto?modelo=${m}`} className={chip(!escolhido && m === modelo)} aria-current={!escolhido && m === modelo ? "page" : undefined}>
                {MODELOS[m].veiculo} {MODELOS[m].ano}
              </Link>
            ))}
            {aFazer.map((v) => (
              <Link
                key={`${v.veiculo}|${v.ano ?? ""}`}
                href={`/admin/previa/moto?veiculo=${encodeURIComponent(v.veiculo)}&ano=${v.ano ?? ""}`}
                aria-current={escolhido === v ? "page" : undefined}
                className={`${chip(escolhido === v)} flex items-center gap-1.5`}
              >
                {v.veiculo} {v.ano ?? "(sem ano)"}
                <span className={`rounded-full px-1.5 py-px text-[9px] font-bold ${escolhido === v ? "bg-white/20" : "bg-pendente/15 text-pendente"}`}>
                  A fazer (Figma)
                </span>
              </Link>
            ))}
          </FaixaArrastavel>
          {erro && <p className="text-xs text-negativo">Não deu para ler os veículos das pessoas: {erro}.</p>}
          {escolhido ? (
            <section className="flex flex-col items-center gap-3 rounded-[14px] border border-black/8 bg-white px-4 pt-4 pb-4 shadow-cartao">
              <div className="flex w-full items-start justify-between gap-3">
                <span className="flex flex-col">
                  <span className="text-sm font-bold">
                    {escolhido.veiculo} {escolhido.ano ?? ""}
                  </span>
                  <span className="text-[11px] text-cinza-escuro">
                    {escolhido.pessoas.length} {escolhido.pessoas.length === 1 ? "pessoa tem" : "pessoas têm"}: {escolhido.pessoas.join(", ")}
                  </span>
                </span>
                <span className="shrink-0 rounded-full bg-pendente/15 px-2 py-0.5 text-[10px] font-bold text-pendente">A fazer (Figma)</span>
              </div>
              <EmBreve modelo={escolhido.veiculo} />
              <p className="text-[11px] text-cinza-escuro">
                {escolhido.ano
                  ? "É o que essa pessoa vê hoje. Para liberar: as 4 fotos (lateral, dianteira e as duas traseiras, 950 × 466, sem fundo) e o modelo com este ano em MODELOS_COM_FOTOS (lib/moto.ts)."
                  : "Sem ano no Perfil: a moto fica sem fotos até a pessoa informar o ano."}
              </p>
            </section>
          ) : (
            <>
              {quemTem.length > 0 && <p className="text-[11px] text-cinza-escuro">Quem tem esta moto: {quemTem.join(", ")}</p>}
              <section className="flex flex-col items-center gap-2 rounded-[14px] border border-black/8 bg-white px-4 pt-4 pb-3 shadow-cartao">
                <div className="flex w-full items-start justify-between">
                  <span className="flex flex-col">
                    <span className="text-sm font-bold">{veiculo}</span>
                    <span className="text-[11px] text-cinza-escuro">Exemplo: relação e pneu de trás na hora de trocar</span>
                  </span>
                  <span className="flex flex-col items-end">
                    <span className="text-[11px] text-cinza-escuro">Odômetro</span>
                    <span className="text-lg font-extrabold">48.320 km</span>
                  </span>
                </div>
                {pasta && (
                  <CarrosselMoto
                    pasta={pasta}
                    descricao={`Prévia da ${veiculo}`}
                    partes={{
                      motor: { situacao: "atencao", fracao: 0.75 },
                      corrente: { situacao: "vencido", fracao: 1.1 },
                      roda_traseira: { situacao: "trocar", fracao: 0.95 },
                      roda_dianteira: { situacao: "ok", fracao: 0.4 },
                      freios: { situacao: "ok", fracao: 0.3 },
                    }}
                  />
                )}
                <div className="flex flex-wrap justify-center gap-x-3 gap-y-1 text-[10px] text-cinza-escuro">
                  {(Object.keys(COR_SITUACAO) as Situacao[]).map((s) => (
                    <span key={s} className="flex items-center gap-1">
                      <span className="size-2.5 rounded-full" style={{ background: COR_SITUACAO[s] }} />
                      {ROTULO_SITUACAO[s]}
                    </span>
                  ))}
                </div>
              </section>
              <Link
                href={`/admin/previa/moto?modelo=${modelo}&tela=primeira`}
                className="rounded-[10px] border border-cinza-claro px-3 py-2.5 text-center text-[13px] font-semibold"
              >
                Ver a primeira visita com esta moto
              </Link>
            </>
          )}
        </>
      )}
    </main>
  );
}
