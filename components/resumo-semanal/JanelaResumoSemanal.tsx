"use client";

import { useEffect, useRef, useState } from "react";
import { PainelLancamento } from "@/components/lancamentos/PainelLancamento";
import { Neve, PiscaPisca } from "@/components/tema/Enfeites";
import { Botao, classeBotao } from "@/components/ui/Botao";
import { useResumoSemanal } from "@/hooks/useResumoSemanal";
import { usePreferencia } from "@/hooks/usePreferencia";
import { dataHoraParaCampos } from "@/lib/data";
import { formatarMoeda } from "@/lib/formatar";
import { formatarKm } from "@/lib/moto";
import { chaveDaSemana, type ResumoDaSemana } from "@/lib/resumo-semanal";

const DIAS = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
const DIAS_LONGOS = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"];
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

/** Preferência do aviso de segunda no Início (o resumo continua no extrato). */
export const PREFERENCIA_AVISO = "resumo-semanal:aviso";
export const preferenciaVisto = (inicio: Date) => `resumo-semanal:visto:${chaveDaSemana(inicio)}`;

/** "7 a 13 de dezembro" ou, quando vira o mês, "30 nov a 6 dez" (cabe numa linha). */
function nomeDaSemana(inicio: Date, fim: Date) {
  const domingo = new Date(fim.getTime() - 1);
  const mesmoMes = inicio.getMonth() === domingo.getMonth();
  return mesmoMes
    ? `${inicio.getDate()} a ${domingo.getDate()} de ${MESES[domingo.getMonth()]}`
    : `${inicio.getDate()} ${MESES[inicio.getMonth()].slice(0, 3)} a ${domingo.getDate()} ${MESES[domingo.getMonth()].slice(0, 3)}`;
}

/** Número que conta até o valor quando aparece (sem animação para quem pediu menos movimento). */
function useContagem(valor: number, atraso: number) {
  const [atual, setAtual] = useState(0);
  // A janela só existe no navegador, então dá para ler a preferência direto.
  const reduzido = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  useEffect(() => {
    if (reduzido) return;
    let quadro = 0;
    const comeco = performance.now() + atraso;
    const passo = (agora: number) => {
      const t = Math.min(1, Math.max(0, (agora - comeco) / 1600));
      setAtual(valor * (1 - (1 - t) ** 4));
      if (t < 1) quadro = requestAnimationFrame(passo);
    };
    quadro = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(quadro);
  }, [valor, atraso, reduzido]);
  return reduzido ? valor : atual;
}

function Numero({ valor, formato, atraso }: { valor: number; formato: (n: number) => string; atraso: number }) {
  const atual = useContagem(valor, atraso);
  return <span aria-label={formato(valor)}>{formato(atual)}</span>;
}

const moeda = (n: number) => formatarMoeda(Math.round(n * 100) / 100);
const inteiro = (n: number) => Math.round(n).toLocaleString("pt-BR");
const km = (n: number) => formatarKm(n);

/** Os 7 dias com uma marca de receita e outra de despesa; tocar num dia abre o lançamento nele. */
function FaixaDias({ resumo, inicio, aoEscolherDia }: { resumo: ResumoDaSemana; inicio: Date; aoEscolherDia?: (dia: string) => void }) {
  return (
    <div className="grid grid-cols-7 gap-1">
      {resumo.dias.map((dia, i) => {
        const data = new Date(inicio.getFullYear(), inicio.getMonth(), inicio.getDate() + i);
        const vazio = !dia.receita && !dia.despesa;
        const conteudo = (
          <>
            <span className={`text-[11px] ${vazio ? "font-bold text-pendente" : "text-cinza-escuro"}`}>{DIAS[i]}</span>
            <span className="flex gap-1" aria-hidden>
              <span className={`size-2 rounded-full ${dia.receita ? "bg-positivo" : "border border-cinza-claro"}`} />
              <span className={`size-2 rounded-full ${dia.despesa ? "bg-negativo" : "border border-cinza-claro"}`} />
            </span>
          </>
        );
        const rotulo = `${DIAS[i]}: ${dia.receita ? "tem receita" : "sem receita"}, ${dia.despesa ? "tem despesa" : "sem despesa"}`;
        return aoEscolherDia ? (
          <button
            key={i}
            type="button"
            aria-label={`${rotulo}. Lançar neste dia`}
            onClick={() => aoEscolherDia(dataHoraParaCampos(data).data)}
            className="flex flex-col items-center gap-1.5 rounded-[10px] py-2 active:bg-cinza-fundo"
          >
            {conteudo}
          </button>
        ) : (
          <span key={i} aria-label={rotulo} className="flex flex-col items-center gap-1.5 py-1">
            {conteudo}
          </span>
        );
      })}
    </div>
  );
}

function Legenda() {
  return (
    <p className="flex justify-center gap-4 text-[11px] text-cinza-escuro">
      <span className="flex items-center gap-1">
        <span className="size-2 rounded-full bg-positivo" /> receita
      </span>
      <span className="flex items-center gap-1">
        <span className="size-2 rounded-full bg-negativo" /> despesa
      </span>
    </p>
  );
}

type Icone = "receita" | "pendente" | "despesa" | "saldo" | "destaque" | "entregas" | "km" | "combustivel";

/** Ícones de linha do resumo, na cor do texto (seguem o tema). */
function IconeResumo({ nome, tamanho = 24 }: { nome: Icone; tamanho?: number }) {
  const caminhos: Record<Icone, React.ReactNode> = {
    receita: <path d="M7 17 17 7M9 7h8v8" />,
    despesa: <path d="M7 7l10 10M17 9v8H9" />,
    pendente: (
      <>
        <circle cx="12" cy="12" r="8.5" />
        <path d="M12 7.5V12l3 2" />
      </>
    ),
    saldo: (
      <>
        <path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H18v3" />
        <path d="M4 7.5v10A1.5 1.5 0 0 0 5.5 19H20v-11H6.5A2.5 2.5 0 0 1 4 7.5Z" />
        <circle cx="16" cy="13.5" r="1.2" />
      </>
    ),
    destaque: <path d="m12 4 2.4 4.9 5.4.8-3.9 3.8.9 5.4-4.8-2.5-4.8 2.5.9-5.4-3.9-3.8 5.4-.8Z" />,
    entregas: (
      <>
        {/* A mesma moto do ícone do app (moto-linha.svg), na cor do texto. */}
        <circle cx="5.5" cy="16.5" r="3" />
        <circle cx="18.5" cy="16.5" r="3" />
        <path d="M5.5 16.5 9 10h5l4.5 6.5M14 10l-1.5-4H10M9 10l3.5 6.5h-7" />
      </>
    ),
    km: (
      <>
        <path d="M4.5 17.5a8.5 8.5 0 1 1 15 0" />
        <path d="M12 14.5 15.5 10" />
        <circle cx="12" cy="15" r="1.3" />
      </>
    ),
    combustivel: (
      <>
        <path d="M5 20V6a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v14M3.5 20h13M5 10h10" />
        <path d="M15 8.5h1.5A1.5 1.5 0 0 1 18 10v5.5a1.5 1.5 0 0 0 3 0V8l-2.5-2.5" />
      </>
    ),
  };
  return (
    <svg viewBox="0 0 24 24" width={tamanho} height={tamanho} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {caminhos[nome]}
    </svg>
  );
}

type Detalhe = { rotulo: string; valor: string; ajuda?: string };

type ItemDoResumo = {
  chave: string;
  icone: Icone;
  rotulo: string;
  valor: number;
  formato: (n: number) => string;
  cor?: string;
  /** O que é esse número, em uma frase. */
  frase: string;
  detalhes: Detalhe[];
  /** Só no resumo completo, sem passo próprio na retrospectiva. */
  soNoFinal?: boolean;
};

const plural = (n: number, um: string, varios: string) => `${n.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} ${n === 1 ? um : varios}`;

const maiuscula = (texto: string) => texto.charAt(0).toUpperCase() + texto.slice(1);

/**
 * Como chamar o bloco dos serviços: quem só faz entrega vê "Entregas", quem só
 * faz corrida (mototáxi) vê "Corridas"; com os dois, ou com categoria criada
 * pela pessoa, vira "Serviços".
 */
function nomeDosServicos(tipos: string[]) {
  if (tipos.length === 1 && tipos[0] === "Entrega") return { titulo: "ENTREGAS", um: "entrega", varios: "entregas", feminino: true };
  if (tipos.length === 1 && tipos[0] === "Corrida") return { titulo: "CORRIDAS", um: "corrida", varios: "corridas", feminino: true };
  return { titulo: "SERVIÇOS", um: "serviço", varios: "serviços", feminino: false };
}

/** O que a quantidade quer dizer em cada categoria de receita (o fixo não tem quantidade que importe). */
function quantidadeDaCategoria(tipo: string, quantidade: number) {
  const nomes: Record<string, [string, string]> = {
    Entrega: ["entrega", "entregas"],
    Corrida: ["corrida", "corridas"],
    Gorjeta: ["gorjeta", "gorjetas"],
  };
  if (tipo === "Fixo") return "Pago pelo estabelecimento";
  const nome = nomes[tipo];
  return nome ? plural(quantidade, nome[0], nome[1]) : `Quantidade: ${quantidade.toLocaleString("pt-BR")}`;
}

/** Os números do resumo, na ordem da retrospectiva. Cada um só entra quando há dados para ele. */
function itensDoResumo(resumo: ResumoDaSemana): ItemDoResumo[] {
  const itens: ItemDoResumo[] = [];
  const { receita, despesa, servicos: e, km: k, combustivel: c } = resumo;
  if (receita) {
    itens.push({
      chave: "receita",
      icone: "receita",
      rotulo: "RECEITA",
      valor: receita.total,
      formato: moeda,
      cor: "text-positivo",
      frase: "Tudo o que entrou na semana. Só conta o que já foi pago.",
      // Do corre aberto por categoria (gorjeta à parte da entrega); sem nada pago do corre, só a linha zerada.
      detalhes: [
        ...(receita.categorias.length
          ? receita.categorias.map((cat) => ({ rotulo: cat.tipo, ajuda: quantidadeDaCategoria(cat.tipo, cat.quantidade), valor: moeda(cat.valor) }))
          : [{ rotulo: "Do corre", ajuda: "Entregas, corridas e gorjetas pagas", valor: moeda(receita.corre) }]),
        ...(receita.pessoal > 0 ? [{ rotulo: "Pessoal", ajuda: "Salário, bolsa e outras entradas", valor: moeda(receita.pessoal) }] : []),
      ],
    });
  }
  if (receita || despesa) {
    // Sempre aparece, mesmo zerado: "nada pendente" também é informação.
    itens.push({
      chave: "pendentes",
      icone: "pendente",
      rotulo: "A RECEBER",
      valor: resumo.pendentes ?? 0,
      formato: moeda,
      cor: "text-pendente",
      frase: resumo.pendentes
        ? "Receitas da semana lançadas como pendentes. Ainda não foram pagas e não entram na soma da receita."
        : resumo.receita
          ? "Nenhuma receita pendente nesta semana: tudo o que foi lançado já foi pago."
          : "Nenhuma receita lançada nesta semana.",
      detalhes: [],
    });
  }
  if (despesa) {
    itens.push({
      chave: "despesa",
      icone: "despesa",
      rotulo: "DESPESA",
      valor: despesa.total,
      formato: moeda,
      cor: "text-negativo",
      frase: "Tudo o que saiu na semana.",
      detalhes: [
        { rotulo: "Do corre", ajuda: "Gastos para trabalhar: combustível, peças, comida na rua", valor: moeda(despesa.corre) },
        ...(despesa.pessoal > 0 ? [{ rotulo: "Pessoal", ajuda: "Gastos de casa e da vida fora do corre", valor: moeda(despesa.pessoal) }] : []),
      ],
    });
  }
  if (receita && despesa) {
    const negativo = resumo.sobrou < 0;
    itens.push({
      chave: "sobrou",
      icone: "saldo",
      rotulo: negativo ? "FALTOU NA SEMANA" : "SOBROU NA SEMANA",
      // "Faltou" já diz que é negativo: o número vai sem o sinal.
      valor: Math.abs(resumo.sobrou),
      formato: moeda,
      cor: negativo ? "text-negativo" : "text-positivo",
      frase: negativo ? "As despesas passaram a receita nesta semana." : "O que ficou depois de tirar as despesas da receita.",
      detalhes: [],
    });
  }
  const { melhorDia: dia, clienteDestaque: cliente } = resumo;
  if (dia || cliente) {
    const linhaCliente = cliente
      ? { rotulo: cliente.nome, ajuda: `Quem mais pagou: ${cliente.parte}% da receita do corre`, valor: moeda(cliente.valor) }
      : null;
    itens.push(
      dia
        ? {
            chave: "destaque",
            soNoFinal: true,
            icone: "destaque",
            rotulo: "MELHOR DIA",
            valor: dia.valor,
            formato: moeda,
            cor: "text-positivo",
            frase: `${DIAS_LONGOS[dia.dia]} foi o dia que mais rendeu na semana, contando a receita do corre já paga.`,
            detalhes: linhaCliente ? [linhaCliente] : [],
          }
        : {
            chave: "destaque",
            soNoFinal: true,
            icone: "destaque",
            rotulo: "QUEM MAIS PAGOU",
            valor: cliente!.valor,
            formato: moeda,
            cor: "text-positivo",
            frase: `${cliente!.nome} trouxe ${cliente!.parte}% da receita do corre já paga na semana.`,
            detalhes: [],
          },
    );
  }
  if (e) {
    const nome = nomeDosServicos(e.tipos.map((t) => t.tipo));
    // Concordância: "entregas lançadas", "serviços lançados".
    const f = nome.feminino;
    const lancados = f ? "lançadas" : "lançados";
    const pagos = f ? "pagas" : "pagos";
    const dos = `${f ? "das" : "dos"} ${nome.varios}`;
    const eles = f ? "elas" : "eles";
    itens.push({
      chave: "servicos",
      icone: "entregas",
      rotulo: nome.titulo,
      valor: e.total,
      formato: inteiro,
      frase: `${maiuscula(nome.varios)} ${lancados} na semana, ${pagos} ou não, em ${plural(e.diasTrabalhados, "dia trabalhado", "dias trabalhados")}.`,
      detalhes: [
        // Quem faz mais de um tipo (entregas e corridas) vê cada um com a sua média.
        ...(e.tipos.length > 1
          ? e.tipos.map((t) => ({
              rotulo: t.tipo,
              ajuda: t.mediaPaga ? `Média de ${moeda(t.mediaPaga)} cada, pelos já pagos` : "Nenhum pago ainda",
              valor: quantidadeDaCategoria(t.tipo, t.quantidade),
            }))
          : []),
        ...(e.porDia != null ? [{ rotulo: "Média por dia", ajuda: "Contando só os dias com receita do corre", valor: plural(e.porDia, nome.um, nome.varios) }] : []),
        ...(e.aReceber > 0
          ? [{ rotulo: `${maiuscula(nome.varios)} a receber`, ajuda: `${maiuscula(lancados)} como pendentes, ainda não ${pagos}`, valor: plural(e.aReceber, nome.um, nome.varios) }]
          : []),
        ...(e.ganhoPorServico
          ? [
              {
                rotulo: `Média por ${nome.um}`,
                ajuda: e.ganhoComAReceber != null ? `Valor ${dos} já ${pagos}, dividido por ${eles}` : `Valor ${dos} dividido por ${eles}`,
                valor: moeda(e.ganhoPorServico),
              },
            ]
          : []),
        ...(e.ganhoComAReceber
          ? [{ rotulo: "Média contando o que falta receber", ajuda: `Valor ${dos} ${pagos} e a receber, dividido por ${f ? "todas" : "todos"}`, valor: moeda(e.ganhoComAReceber) }]
          : []),
      ],
    });
  }
  if (k) {
    const ate = k.ate ? `${DIAS[(k.ate.getDay() + 6) % 7].toLowerCase()}, ${dataHoraParaCampos(k.ate).data.split("-").reverse().slice(0, 2).join("/")}` : null;
    itens.push({
      chave: "km",
      icone: "km",
      rotulo: "QUILOMETRAGEM",
      valor: k.total,
      formato: km,
      frase: ate
        ? `Rodados até ${ate}, a última vez que você atualizou o km. O resto da semana entra quando atualizar de novo.`
        : "Quanto a moto rodou na semana, pelas atualizações do km.",
      detalhes: [
        ...(k.ganhoPorKm
          ? [
              {
                rotulo: "Receita por km",
                ajuda: k.ganhoComAReceber != null ? "Quanto cada km rodado trouxe de receita do corre já paga" : "Quanto cada km rodado trouxe de receita do corre",
                valor: moeda(k.ganhoPorKm),
              },
            ]
          : []),
        ...(k.ganhoComAReceber
          ? [{ rotulo: "Por km contando o que falta receber", ajuda: "Receita paga e a receber, dividida pelos km rodados", valor: moeda(k.ganhoComAReceber) }]
          : []),
      ],
    });
  }
  if (c) {
    itens.push({
      chave: "combustivel",
      icone: "combustivel",
      rotulo: "COMBUSTÍVEL",
      valor: c.total,
      formato: moeda,
      frase: "Gasto com combustível lançado na semana.",
      detalhes: [
        ...(c.custoPorKm != null ? [{ rotulo: "Custo por km", ajuda: "Quanto de combustível cada km rodado custou", valor: moeda(c.custoPorKm) }] : []),
        ...(c.receitaPorReal
          ? [
              {
                rotulo: "Retorno do combustível",
                ajuda: c.receitaComAReceber != null ? "Receita do corre já paga para cada R$ 1 de combustível" : "Receita do corre para cada R$ 1 de combustível",
                valor: moeda(c.receitaPorReal),
              },
            ]
          : []),
        ...(c.receitaComAReceber
          ? [{ rotulo: "Retorno contando o que falta receber", ajuda: "Receita paga e a receber para cada R$ 1 de combustível", valor: moeda(c.receitaComAReceber) }]
          : []),
      ],
    });
  }
  return itens;
}

function LinhaDetalhe({ detalhe }: { detalhe: Detalhe }) {
  return (
    <span className="flex items-center justify-between gap-3 text-left">
      <span className="flex min-w-0 flex-col">
        <span className="text-[13px] font-semibold">{detalhe.rotulo}</span>
        {detalhe.ajuda && <span className="text-[11px] leading-tight text-cinza-escuro">{detalhe.ajuda}</span>}
      </span>
      <span className="shrink-0 text-[14px] font-extrabold">{detalhe.valor}</span>
    </span>
  );
}

function ListaDetalhes({ detalhes }: { detalhes: Detalhe[] }) {
  return (
    <span className="flex flex-col divide-y divide-black/6">
      {detalhes.map((d) => (
        <span key={d.rotulo} className="py-2 first:pt-0 last:pb-0">
          <LinhaDetalhe detalhe={d} />
        </span>
      ))}
    </span>
  );
}

/** Resumo completo: os mesmos números da retrospectiva, um cartão para cada, subindo um depois do outro. */
function Blocos({ itens }: { itens: ItemDoResumo[] }) {
  return (
    <>
      {itens.map((item, i) => (
        <section
          key={item.chave}
          className="surgir flex flex-col gap-2 rounded-[14px] border border-black/8 bg-white px-4 py-3.5 shadow-cartao"
          style={{ animationDelay: `${i * 140}ms` }}
        >
          <div className="flex items-center gap-3">
            <span className={`grid size-10 shrink-0 place-items-center rounded-full bg-cinza-fundo ${item.cor ?? "text-marinho"}`}>
              <IconeResumo nome={item.icone} tamanho={21} />
            </span>
            <div className="flex min-w-0 flex-col">
              <h3 className="text-[11px] font-semibold tracking-[0.66px] text-cinza">{item.rotulo}</h3>
              <span className={`text-2xl leading-tight font-extrabold ${item.cor ?? ""}`}>
                <Numero valor={item.valor} formato={item.formato} atraso={i * 140 + 150} />
              </span>
            </div>
          </div>
          <p className="text-[12px] leading-snug text-cinza-escuro">{item.frase}</p>
          {item.detalhes.length > 0 && (
            <div className="mt-0.5 rounded-[10px] bg-cinza-fundo/60 px-3 py-2.5">
              <ListaDetalhes detalhes={item.detalhes} />
            </div>
          )}
        </section>
      ))}
    </>
  );
}

/** O que daria para ver a mais: só a primeira dica que valer, para não virar sermão. */
function dica(resumo: ResumoDaSemana) {
  if (!resumo.km) return "Atualize a quilometragem toda semana para ver quanto você roda e quanto ganha por km.";
  if (!resumo.combustivel) return "Lance o combustível como despesa para ver o custo por km rodado.";
  return null;
}

/**
 * Faixa de cima com o mesmo fundo do cabeçalho do Início: segue o tema do app
 * e, no Clássico em dezembro, ganha neve e pisca-pisca como lá.
 */
function Faixa({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <header className={`natal-folga relative overflow-hidden bg-linear-to-r from-marinho from-40% to-cinza-escuro to-130% text-white ${className}`}>
      <Neve />
      <PiscaPisca local="topo" fio="claro" pequeno />
      <div className="relative">{children}</div>
    </header>
  );
}

/** Um número da retrospectiva: ícone que salta, número contando e a explicação logo abaixo. */
function Cena({ item }: { item: ItemDoResumo }) {
  return (
    <span className="flex w-full flex-col items-center gap-2.5">
      <span className={`icone-salta relative grid size-16 place-items-center rounded-full bg-cinza-fundo ${item.cor ?? "text-marinho"}`}>
        <span aria-hidden className="anel-pulsa absolute inset-0 rounded-full border-2 border-current" />
        <IconeResumo nome={item.icone} tamanho={30} />
      </span>
      <span className="surgir text-[12px] font-semibold tracking-[0.72px] text-cinza" style={{ animationDelay: "120ms" }}>
        {item.rotulo}
      </span>
      <span className={`surgir text-[42px] leading-none font-black ${item.cor ?? ""}`} style={{ animationDelay: "200ms" }}>
        <Numero valor={item.valor} formato={item.formato} atraso={350} />
      </span>
      <span className="surgir max-w-[290px] text-[13px] leading-snug text-cinza-escuro" style={{ animationDelay: "500ms" }}>
        {item.frase}
      </span>
      {item.detalhes.length > 0 && (
        <span className="surgir mt-1 flex w-full flex-col rounded-[14px] bg-white px-4 py-3 shadow-cartao" style={{ animationDelay: "800ms" }}>
          <ListaDetalhes detalhes={item.detalhes} />
        </span>
      )}
    </span>
  );
}

/**
 * Resumo da semana (Pro). Sempre abre pela capa: a semana com as setas, os 7
 * dias com o que foi lançado em cada um (sem dizer o que "falta": folga é
 * escolha de cada um), "Ver resumo" e "Sair". Ver resumo abre a retrospectiva,
 * um número por vez, e no fim o resumo completo. Trocar de semana em qualquer
 * ponto volta para a capa da semana escolhida.
 */
export function JanelaResumoSemanal({ aoFechar }: { aoFechar: () => void }) {
  const [voltar, setVoltar] = useState(1);
  const { inicio, fim, resumo, carregando, erro, tentarDeNovo } = useResumoSemanal(voltar);
  const [fase, setFase] = useState<"capa" | "historia" | "completo">("capa");
  const [passo, setPasso] = useState(0);
  const [diaParaLancar, setDiaParaLancar] = useState<string | null>(null);
  const [aviso, setAviso] = usePreferencia(PREFERENCIA_AVISO, true);
  const [, marcarVisto] = usePreferencia(preferenciaVisto(inicio), false);
  const sair = useRef<HTMLButtonElement>(null);

  const itens = resumo ? itensDoResumo(resumo) : [];
  const passos = itens.filter((it) => !it.soNoFinal);
  // Se a semana mudar e não houver números (ou der erro), a retrospectiva não tem o que mostrar.
  const etapa = fase !== "capa" && (!resumo || passos.length === 0) ? "capa" : fase;

  useEffect(() => {
    sair.current?.focus();
    // Com o painel de lançar aberto por cima, o Esc é dele: fecha só o painel.
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && !diaParaLancar && aoFechar();
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [aoFechar, etapa, diaParaLancar]);

  // Viu o resumo da semana passada até o fim: o cartão do Início some.
  useEffect(() => {
    if (etapa === "completo" && voltar === 1) marcarVisto(true);
  }, [etapa, voltar, marcarVisto]);

  const avancar = () => (passo + 1 < passos.length ? setPasso(passo + 1) : setFase("completo"));
  const mudarSemana = (p: number) => {
    setVoltar((v) => Math.max(1, v + p));
    setFase("capa");
    setPasso(0);
  };
  const verResumo = () => {
    setPasso(0);
    setFase("historia");
  };

  const setas = (titulo: string) => (
    <div className="flex items-center justify-between gap-2">
      <button type="button" onClick={() => mudarSemana(1)} aria-label="Semana anterior" className="grid size-9 place-items-center rounded-full active:bg-white/10">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="m15 6-6 6 6 6" />
        </svg>
      </button>
      <h2 id="resumo-semana-titulo" className="text-center text-lg font-extrabold">
        {titulo}
      </h2>
      <button
        type="button"
        onClick={() => mudarSemana(-1)}
        disabled={voltar === 1}
        aria-label="Semana seguinte"
        className="grid size-9 place-items-center rounded-full active:bg-white/10 disabled:opacity-30"
      >
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="m9 6 6 6-6 6" />
        </svg>
      </button>
    </div>
  );
  const rotuloSemana = <p className="text-center text-[11px] font-semibold tracking-[0.66px] text-dourado">SUA SEMANA</p>;
  const botaoSair = (
    <button ref={sair} type="button" onClick={aoFechar} className={classeBotao("contorno")}>
      Sair
    </button>
  );

  // Capa e retrospectiva: cartão no meio da tela.
  if (etapa !== "completo") {
    // Se os números mudarem no meio (lançamento novo noutra aba), fica no último passo que existe.
    const item = etapa === "historia" ? passos[Math.min(passo, passos.length - 1)] : null;
    return (
      <div className="fixed inset-0 z-50 grid place-items-center bg-black/65 px-4 backdrop-blur-[3px]">
        <div role="dialog" aria-modal aria-labelledby="resumo-semana-titulo" className="entrar-janela w-full max-w-[400px] overflow-hidden rounded-[22px] bg-fundo shadow-cartao">
          <Faixa className="px-3 pt-3.5 pb-4">
            {rotuloSemana}
            {item ? (
              <>
                <h2 id="resumo-semana-titulo" className="text-center text-lg font-extrabold">
                  {nomeDaSemana(inicio, fim)}
                </h2>
                <div className="mt-3 flex gap-1 px-1" role="progressbar" aria-valuemin={1} aria-valuemax={passos.length} aria-valuenow={passo + 1}>
                  {passos.map((it, i) => (
                    <span key={it.chave} className="h-1 flex-1 overflow-hidden rounded-full bg-white/25">
                      <span className={`block h-full rounded-full bg-dourado transition-[width] duration-500 ${i <= passo ? "w-full" : "w-0"}`} />
                    </span>
                  ))}
                </div>
              </>
            ) : (
              setas(nomeDaSemana(inicio, fim))
            )}
          </Faixa>

          {item ? (
            <button type="button" onClick={avancar} className="flex min-h-[380px] w-full flex-col items-center justify-between gap-4 px-5 pt-7 pb-5 text-center">
              <Cena key={`${voltar}-${item.chave}`} item={item} />
              <span className="flex flex-col items-center gap-1">
                <span className="flex items-center gap-1 text-[13px] font-bold text-dourado-texto">
                  <span className="animate-pulse">{passo + 1 < passos.length ? "Toque para continuar" : "Toque para ver o resumo completo"}</span>
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="seta-anda">
                    <path d="m9 6 6 6-6 6" />
                  </svg>
                </span>
                <span className="text-[11px] text-cinza-escuro">
                  {passo + 1} de {passos.length}
                </span>
              </span>
            </button>
          ) : (
            <div className="flex flex-col gap-3 px-5 pt-5 pb-5">
              {erro ? (
                <div className="flex flex-col items-center gap-3 py-5 text-center">
                  <p className="text-[13px] text-negativo">{erro.message}</p>
                  <button type="button" onClick={tentarDeNovo} className="text-[13px] font-bold text-dourado-texto">
                    Tentar de novo
                  </button>
                </div>
              ) : carregando || !resumo ? (
                <p className="py-8 text-center text-[13px] text-cinza-escuro">Carregando...</p>
              ) : itens.length === 0 ? (
                <div key={voltar} className="surgir flex flex-col items-center gap-2 py-6 text-center">
                  <span className="grid size-14 place-items-center rounded-full bg-cinza-fundo text-cinza-escuro">
                    <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                      <rect x="4" y="5" width="16" height="15" rx="2" />
                      <path d="M8 3v4M16 3v4M4 10h16" />
                    </svg>
                  </span>
                  <p className="text-[14px] font-bold">Nada lançado nesta semana</p>
                  <p className="max-w-[260px] text-[12px] text-cinza-escuro">Navegue pelas setas para consultar outras semanas.</p>
                </div>
              ) : (
                <div key={voltar} className="surgir flex flex-col gap-3">
                  <div className="rounded-[14px] border border-black/8 bg-white px-1 py-1.5 shadow-cartao">
                    <FaixaDias resumo={resumo} inicio={inicio} aoEscolherDia={setDiaParaLancar} />
                  </div>
                  <Legenda />
                  <p className="text-center text-[12px] text-cinza-escuro">
                    {resumo.semLancamento.length ? (
                      <>
                        Sem lançamentos em: <b>{resumo.semLancamento.map((i) => DIAS[i]).join(", ")}</b>. Se faltou algo, toque no dia para lançar.
                      </>
                    ) : (
                      "Todos os dias da semana têm lançamento."
                    )}
                  </p>
                  <Botao type="button" onClick={verResumo}>
                    Ver resumo
                  </Botao>
                </div>
              )}
              {botaoSair}
            </div>
          )}
        </div>
        {diaParaLancar && <PainelLancamento dia={diaParaLancar} aoFechar={() => setDiaParaLancar(null)} />}
      </div>
    );
  }

  // Resumo completo: tudo junto. As setas levam à capa da outra semana.
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 backdrop-blur-[2px] sm:px-6">
      <div role="dialog" aria-modal aria-labelledby="resumo-semana-titulo" className="entrar-janela flex h-full w-full flex-col overflow-hidden bg-fundo sm:h-auto sm:max-h-[90dvh] sm:max-w-[440px] sm:rounded-[20px]">
        {/* shrink-0: com a lista comprida, a coluna espremia a faixa e cortava o espaço de baixo. */}
        <Faixa className="shrink-0 px-4 pt-[calc(env(safe-area-inset-top)+14px)] pb-4 sm:pt-4">
          {rotuloSemana}
          <div className="mt-1">{setas(nomeDaSemana(inicio, fim))}</div>
        </Faixa>

        <div className="flex flex-1 flex-col gap-3 overflow-y-auto px-4 pt-4 pb-4">
          {resumo && (
            <>
              <div className="surgir rounded-[14px] border border-black/8 bg-white px-2 py-1.5 shadow-cartao">
                <FaixaDias resumo={resumo} inicio={inicio} aoEscolherDia={setDiaParaLancar} />
              </div>
              <Legenda />
              {resumo.semLancamento.length > 0 && (
                <p className="text-center text-[11px] text-cinza-escuro">
                  Sem lançamentos em: {resumo.semLancamento.map((i) => DIAS[i]).join(", ")}. Toque no dia para lançar.
                </p>
              )}
              <Blocos itens={itens} />
              {dica(resumo) && <p className="px-2 text-center text-[11px] text-cinza-escuro">{dica(resumo)}</p>}
            </>
          )}
        </div>

        <footer className="flex shrink-0 flex-col gap-3 border-t border-black/8 bg-fundo px-4 pt-3 pb-[calc(env(safe-area-inset-bottom)+14px)]">
          <label className="flex items-center justify-center gap-2 text-[12px] text-cinza-escuro">
            <input type="checkbox" checked={aviso} onChange={(e) => setAviso(e.target.checked)} className="size-4 accent-dourado" />
            Avisar no Início quando o resumo da semana estiver pronto
          </label>
          <button ref={sair} type="button" onClick={aoFechar} className={classeBotao()}>
            Sair
          </button>
        </footer>
      </div>

      {diaParaLancar && <PainelLancamento dia={diaParaLancar} aoFechar={() => setDiaParaLancar(null)} />}
    </div>
  );
}
