"use client";

import { useState } from "react";
import { AvisoErro } from "@/components/ui/AvisoErro";
import { Botao } from "@/components/ui/Botao";
import { CampoTexto } from "@/components/ui/CampoTexto";
import { ConfirmarExclusao } from "@/components/ui/ConfirmarExclusao";
import { PainelInferior } from "@/components/ui/PainelInferior";
import { useCorrigirLeitura, useExcluirLeitura, useHistoricoKm } from "@/hooks/useMoto";
import { formatarKm } from "@/lib/moto";
import { intervaloDoPeriodo } from "@/lib/periodo";
import { historicoPorMes, limitesDaLeitura, mediaPorDia, rodadoEntre, type Leitura } from "@/lib/quilometragem";

const doisDigitos = (n: number) => String(n).padStart(2, "0");

/** "16/12 · 14:32" */
function quando(iso: string) {
  const d = new Date(iso);
  return `${doisDigitos(d.getDate())}/${doisDigitos(d.getMonth() + 1)} · ${doisDigitos(d.getHours())}:${doisDigitos(d.getMinutes())}`;
}

/** "em 6 dias", "em 1 dia", "no mesmo dia". */
function emQuantoTempo(dias: number) {
  const inteiros = Math.round(dias);
  if (inteiros < 1) return "no mesmo dia";
  return `em ${inteiros} ${inteiros === 1 ? "dia" : "dias"}`;
}

/** Corrigir o valor de uma leitura (dentro da anterior e da seguinte) ou apagá-la. */
function PainelLeitura({ leitura, leituras, aoFechar }: { leitura: Leitura; leituras: Leitura[]; aoFechar: () => void }) {
  const corrigir = useCorrigirLeitura();
  const excluir = useExcluirLeitura();
  const [valor, setValor] = useState(String(leitura.km));
  const [confirmando, setConfirmando] = useState(false);
  const { minimo, maximo } = limitesDaLeitura(leituras, leitura.id);
  const km = Number(valor || 0);
  const erro = !valor
    ? undefined
    : km < minimo
      ? `Não pode ser menor que a leitura anterior (${formatarKm(minimo)}).`
      : maximo != null && km > maximo
        ? `Não pode passar da leitura seguinte (${formatarKm(maximo)}).`
        : undefined;
  // A única leitura não sai: sem ela a Saúde da moto volta para a primeira visita.
  const podeExcluir = leituras.length > 1;

  if (confirmando) {
    return (
      <ConfirmarExclusao
        titulo="Excluir esta leitura?"
        mensagem={excluir.error?.message ?? `Some do histórico a leitura de ${formatarKm(leitura.km)} (${quando(leitura.registrado_em)}). Não tem como desfazer.`}
        excluindo={excluir.isPending}
        aoCancelar={() => setConfirmando(false)}
        aoConfirmar={() => excluir.mutate(leitura.id, { onSuccess: aoFechar })}
      />
    );
  }

  return (
    <PainelInferior
      idTitulo="leitura-titulo"
      aoFechar={aoFechar}
      aoEnviar={(e) => {
        e.preventDefault();
        if (valor && !erro) corrigir.mutate({ id: leitura.id, km }, { onSuccess: aoFechar });
      }}
    >
      <h2 id="leitura-titulo" className="text-lg font-extrabold">
        Corrigir leitura
      </h2>
      <p className="text-xs text-cinza-escuro">Registrada em {quando(leitura.registrado_em)}.</p>
      <AvisoErro mensagem={corrigir.error?.message} />
      <CampoTexto
        rotulo="Quanto marcava o painel?"
        inputMode="numeric"
        value={valor}
        onChange={(e) => setValor(e.target.value.replace(/\D/g, "").slice(0, 7))}
        erro={erro}
      />
      <Botao type="submit" disabled={!valor || !!erro || corrigir.isPending}>
        {corrigir.isPending ? "Salvando..." : "Salvar"}
      </Botao>
      {podeExcluir && (
        <button type="button" onClick={() => setConfirmando(true)} className="self-center py-1 text-xs font-semibold text-negativo">
          Excluir leitura
        </button>
      )}
    </PainelInferior>
  );
}

/** Seta de linha que gira quando o mês abre. */
function Seta({ aberta }: { aberta: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={`text-cinza transition-transform ${aberta ? "rotate-180" : ""}`}>
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

/** Meses carregados de cada vez no histórico. */
const MESES_POR_VEZ = 3;

/**
 * Quanto a moto rodou: na semana, no mês e a média por dia, mais o histórico do
 * odômetro agrupado por mês. Com o tempo a lista cresce, então cada mês vira
 * uma linha com o total rodado; só o mais recente já vem aberto, e os meses
 * mais antigos são carregados quando a pessoa pede. Tocar numa leitura abre a
 * correção (digitou errado) ou a exclusão.
 */
export function HistoricoKm({ leituras }: { leituras: Leitura[] }) {
  const [meses, setMeses] = useState(MESES_POR_VEZ);
  const historico = useHistoricoKm(meses);
  // Mês aberto escolhido pela pessoa; sem escolha, o mais recente fica aberto.
  const [abertos, setAbertos] = useState<Set<string> | null>(null);
  const [aberta, setAberta] = useState<Leitura | null>(null);
  const agora = new Date();
  const semana = intervaloDoPeriodo({ tipo: "semana" }, agora);
  const mes = intervaloDoPeriodo({ tipo: "mes" }, agora);
  const media = mediaPorDia(leituras, agora);

  const dados = historico.data;
  // A leitura de antes do período só serve de ponto de partida: o mês dela não aparece.
  const grupos = dados ? historicoPorMes(dados.leituras, agora).filter((g) => g.chave >= chaveDoMes(dados.desde)) : [];
  const estaAberto = (chave: string) => (abertos ? abertos.has(chave) : chave === grupos[0]?.chave);
  const alternar = (chave: string) => {
    const atual = new Set(abertos ?? (grupos[0] ? [grupos[0].chave] : []));
    if (atual.has(chave)) atual.delete(chave);
    else atual.add(chave);
    setAbertos(atual);
  };

  const linhas: [string, string][] = [
    ["Rodou nesta semana", formatarKm(rodadoEntre(leituras, semana.inicio, semana.fim))],
    ["Rodou neste mês", formatarKm(rodadoEntre(leituras, mes.inicio, mes.fim))],
    ["Média por dia", media == null ? "—" : formatarKm(media)],
  ];

  return (
    <section className="flex flex-col gap-1.5">
      <div className="rounded-[12px] border border-black/8 bg-white px-3.5 shadow-cartao">
        {leituras.length < 2 ? (
          <p className="py-3 text-[13px] text-cinza-escuro">Atualize a quilometragem de novo nos próximos dias para ver quanto você roda.</p>
        ) : (
          <dl>
            {linhas.map(([rotulo, valor]) => (
              <div key={rotulo} className="flex items-baseline justify-between gap-2 border-b border-black/6 py-2.5 last:border-b-0">
                <dt className="text-[13px]">{rotulo}</dt>
                <dd className="text-[13px] font-bold">{valor}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
      {media != null && <p className="px-2 text-[11px] text-cinza-escuro">Média dos últimos 30 dias. Quando a atualização junta vários dias, os km são divididos entre eles.</p>}

      <h2 className="mt-3 text-[11px] font-semibold tracking-[0.66px] text-cinza">HISTÓRICO DO ODÔMETRO · TOQUE PARA CORRIGIR</h2>
      <AvisoErro mensagem={historico.error?.message} />
      {historico.isPending && <p className="text-center text-[13px] text-cinza-escuro">Carregando...</p>}
      <ul className="flex flex-col gap-2">
        {grupos.map((grupo) => {
          const aberto = estaAberto(grupo.chave);
          const qtd = grupo.trechos.length;
          return (
            <li key={grupo.chave} className="overflow-hidden rounded-[12px] border border-black/8 bg-white shadow-cartao">
              <button type="button" aria-expanded={aberto} onClick={() => alternar(grupo.chave)} className="flex w-full items-center justify-between gap-3 px-3.5 py-3 text-left">
                <span className="flex flex-col">
                  <span className="text-[13px] font-bold">{grupo.nome}</span>
                  <span className="text-[11px] text-cinza-escuro">
                    {qtd} {qtd === 1 ? "leitura" : "leituras"}
                  </span>
                </span>
                <span className="flex items-center gap-2">
                  <span className="text-[13px] font-semibold">{formatarKm(grupo.rodado)}</span>
                  <Seta aberta={aberto} />
                </span>
              </button>
              {aberto && (
                <ul className="border-t border-black/6">
                  {grupo.trechos.map(({ leitura, rodado, dias }) => (
                    <li key={leitura.id} className="border-b border-black/6 last:border-b-0">
                      <button type="button" onClick={() => setAberta(leitura)} className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left">
                        <span className="flex flex-col">
                          <span className="text-[13px]">{formatarKm(leitura.km)}</span>
                          <span className="text-[11px] text-cinza-escuro">{quando(leitura.registrado_em)}</span>
                        </span>
                        <span className="flex flex-col items-end">
                          {rodado == null || dias == null ? (
                            <span className="text-[11px] text-cinza-escuro">Primeira leitura</span>
                          ) : (
                            <>
                              <span className="text-[13px] font-semibold">+{formatarKm(rodado)}</span>
                              <span className="text-[11px] text-cinza-escuro">{emQuantoTempo(dias)}</span>
                            </>
                          )}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
      {dados?.temAnteriores && (
        <button
          type="button"
          disabled={historico.isFetching}
          onClick={() => setMeses((m) => m + MESES_POR_VEZ)}
          className="self-center py-1 text-[11px] font-semibold text-dourado disabled:opacity-60"
        >
          {historico.isFetching ? "Carregando..." : "Ver meses anteriores"}
        </button>
      )}

      {aberta && dados && <PainelLeitura leitura={aberta} leituras={dados.leituras} aoFechar={() => setAberta(null)} />}
    </section>
  );
}

function chaveDoMes(data: Date) {
  return `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, "0")}`;
}
