// Resumo da semana (lib/resumo-semanal.ts). Rodar: npm run testar
import { test } from "node:test";
import assert from "node:assert/strict";
import { chaveDaSemana, resumirSemana, semanaFechada } from "../lib/resumo-semanal.ts";

const em = (dia, hora = 12) => new Date(2026, 11, dia, hora).toISOString();
// Semana de segunda 07/12 a domingo 13/12.
const { inicio, fim } = semanaFechada(1, new Date(2026, 11, 16));

test("semana fechada: a de segunda a domingo antes da atual", () => {
  assert.equal(chaveDaSemana(inicio), "2026-12-07");
  assert.equal(fim.getDate(), 14);
});

test("resumo com tudo lançado", () => {
  const r = resumirSemana({
    inicio,
    fim,
    receitas: [
      { tipo: "Entrega", valor_total: 100, quantidade: 10, status_pagamento: "pago", data_hora: em(7) },
      { tipo: "Entrega", valor_total: 50, quantidade: 5, status_pagamento: "pago", data_hora: em(8) },
      { tipo: "Entrega", valor_total: 20, quantidade: 2, status_pagamento: "pendente", data_hora: em(8) },
    ],
    despesas: [
      { tipo: "Combustível", valor_total: 30, do_corre: true, data_hora: em(7) },
      { tipo: "Mercado", valor_total: 40, do_corre: false, data_hora: em(9) },
    ],
    entradas: [{ valor: 10, data_hora: em(10) }],
    leituras: [
      { id: "a", km: 1000, registrado_em: em(6, 20) },
      { id: "b", km: 1300, registrado_em: em(14, 8) },
    ],
  });
  assert.deepEqual(r.receita, { total: 160, corre: 150, pessoal: 10, categorias: [{ tipo: "Entrega", valor: 150, quantidade: 15 }] });
  assert.deepEqual(r.despesa, { total: 70, corre: 30, pessoal: 40 });
  assert.equal(r.pendentes, 20);
  assert.deepEqual(r.semLancamento, [4, 5, 6]); // sex, sáb, dom
  assert.equal(r.servicos.total, 17);
  assert.equal(r.servicos.diasTrabalhados, 2);
  assert.ok(r.km && r.km.total > 250 && r.km.total < 300);
  assert.equal(r.km.ate, null);
  assert.equal(r.combustivel.receitaPorReal, 5);
  // Pago e a receber separados: 150 pagos em 15 entregas pagas; 170 em 17 contando as 2 pendentes.
  assert.equal(r.servicos.aReceber, 2);
  assert.equal(r.servicos.ganhoPorServico, 10);
  assert.equal(r.servicos.ganhoComAReceber, 10);
  assert.equal(r.combustivel.receitaComAReceber, 5.67);
  assert.ok(r.km.ganhoComAReceber > r.km.ganhoPorKm);
});

test("sem dados de km nem combustível, os blocos somem em vez de mostrar zero", () => {
  const r = resumirSemana({
    inicio,
    fim,
    receitas: [{ tipo: "Corrida", valor_total: 25, quantidade: 1, status_pagamento: "pago", data_hora: em(9) }],
    despesas: [],
    entradas: [],
    leituras: [{ id: "a", km: 1000, registrado_em: em(9) }],
  });
  assert.equal(r.km, null);
  assert.equal(r.combustivel, null);
  assert.equal(r.despesa, null);
  assert.equal(r.vazia, false);
});

test("km só até a última leitura quando ela cai no meio da semana", () => {
  const r = resumirSemana({
    inicio,
    fim,
    receitas: [],
    despesas: [],
    entradas: [],
    leituras: [
      { id: "a", km: 1000, registrado_em: em(6) },
      { id: "b", km: 1200, registrado_em: em(10) },
    ],
  });
  assert.equal(r.vazia, true);
  assert.equal(r.km.ate.getDate(), 10);
});

// Casos forçados: dados incompletos, bordas da semana e virada de ano.
const vazio = { receitas: [], despesas: [], entradas: [], leituras: [], inicio, fim };

test("semana vazia: tudo null, sem dividir por zero", () => {
  const r = resumirSemana(vazio);
  assert.equal(r.vazia, true);
  assert.deepEqual(r.semLancamento, [0, 1, 2, 3, 4, 5, 6]);
  for (const bloco of ["receita", "despesa", "pendentes", "servicos", "km", "combustivel"]) assert.equal(r[bloco], null, bloco);
  assert.equal(r.sobrou, 0);
});

test("tudo pendente: sem média paga, só a média contando o que falta receber", () => {
  const r = resumirSemana({
    ...vazio,
    receitas: [{ tipo: "Entrega", valor_total: 80, quantidade: 8, status_pagamento: "pendente", data_hora: em(9) }],
  });
  assert.equal(r.receita.total, 0);
  assert.equal(r.pendentes, 80);
  assert.equal(r.servicos.total, 8);
  assert.equal(r.servicos.aReceber, 8);
  assert.equal(r.servicos.ganhoPorServico, null);
  assert.equal(r.servicos.ganhoComAReceber, 10);
});

test("só despesa: falta na semana e nenhum bloco de receita", () => {
  const r = resumirSemana({ ...vazio, despesas: [{ tipo: "Combustível", valor_total: 50.5, do_corre: true, data_hora: em(11) }] });
  assert.equal(r.receita, null);
  assert.equal(r.sobrou, -50.5);
  assert.equal(r.combustivel.total, 50.5);
  assert.equal(r.combustivel.custoPorKm, null);
  assert.equal(r.combustivel.receitaPorReal, 0); // zero: a tela esconde a linha
});

test("só outra entrada: conta como dia com receita, mas não como dia trabalhado", () => {
  const r = resumirSemana({ ...vazio, entradas: [{ valor: 850, data_hora: em(10) }] });
  assert.equal(r.receita.pessoal, 850);
  assert.equal(r.receita.corre, 0);
  assert.equal(r.dias[3].receita, true);
  assert.equal(r.servicos, null);
});

test("bordas: segunda 00h e domingo 23h59 entram; o que cair fora da semana não marca dia", () => {
  const r = resumirSemana({
    ...vazio,
    despesas: [
      { tipo: "Peças", valor_total: 1, data_hora: new Date(2026, 11, 7, 0, 0).toISOString() },
      { tipo: "Peças", valor_total: 1, data_hora: new Date(2026, 11, 13, 23, 59).toISOString() },
      { tipo: "Peças", valor_total: 1, data_hora: new Date(2026, 11, 14, 0, 0).toISOString() },
    ],
  });
  assert.equal(r.dias[0].despesa, true);
  assert.equal(r.dias[6].despesa, true);
  assert.deepEqual(r.semLancamento, [1, 2, 3, 4, 5]);
});

test("centavos sem erro de ponto flutuante", () => {
  const r = resumirSemana({
    ...vazio,
    receitas: [0.1, 0.2, 0.7].map((v) => ({ tipo: "Gorjeta", valor_total: v, quantidade: 1, status_pagamento: "pago", data_hora: em(8) })),
  });
  assert.equal(r.receita.total, 1);
});

test("virada de ano: semana de 28/12 a 03/01", () => {
  const s = semanaFechada(1, new Date(2027, 0, 6));
  assert.equal(chaveDaSemana(s.inicio), "2026-12-28");
  assert.equal(chaveDaSemana(s.fim), "2027-01-04");
});

test("odômetro sem leitura na semana ou voltando para trás não gera km", () => {
  const leituras = [
    { id: "a", km: 5000, registrado_em: em(8) },
    { id: "b", km: 4900, registrado_em: em(12) },
  ];
  const r = resumirSemana({ ...vazio, leituras });
  assert.equal(r.km, null);
});

test("sem pendentes, nenhuma conta com o que falta receber", () => {
  const r = resumirSemana({
    ...vazio,
    receitas: [
      { tipo: "Entrega", valor_total: 90, quantidade: 9, status_pagamento: "pago", data_hora: em(9) },
      { tipo: "Fixo", valor_total: 60, quantidade: 1, status_pagamento: "pago", data_hora: em(9) },
    ],
  });
  assert.equal(r.servicos.total, 9); // o fixo não é entrega
  assert.equal(r.servicos.aReceber, 0);
  assert.equal(r.servicos.ganhoPorServico, 10); // o fixo de 60 não entra na média por entrega
  assert.equal(r.servicos.ganhoComAReceber, null);
});

test("corrida pendente conta como entrega a receber (só o fixo fica de fora)", () => {
  const r = resumirSemana({
    ...vazio,
    receitas: [
      { tipo: "Entrega", valor_total: 100, quantidade: 10, status_pagamento: "pago", data_hora: em(9) },
      { tipo: "Corrida", valor_total: 30, quantidade: 1, status_pagamento: "pendente", data_hora: em(10) },
    ],
  });
  assert.equal(r.servicos.total, 11);
  assert.equal(r.servicos.aReceber, 1);
  assert.equal(r.servicos.ganhoPorServico, 10);
  assert.equal(r.servicos.ganhoComAReceber, 11.82);
});

test("caso da conta teste: fixo pago, entrega e corrida pendentes", () => {
  const r = resumirSemana({
    ...vazio,
    receitas: [
      { tipo: "Entrega", valor_total: 80, quantidade: 10, status_pagamento: "pago", data_hora: em(7) },
      { tipo: "Entrega", valor_total: 40, quantidade: 5, status_pagamento: "pendente", data_hora: em(8) },
      { tipo: "Corrida", valor_total: 25, quantidade: 1, status_pagamento: "pendente", data_hora: em(9) },
      { tipo: "Fixo", valor_total: 100, quantidade: 1, status_pagamento: "pago", data_hora: em(9) },
    ],
    despesas: [{ tipo: "Combustível", valor_total: 50, do_corre: true, data_hora: em(10) }],
  });
  assert.equal(r.servicos.total, 16);
  assert.equal(r.servicos.aReceber, 6);
  assert.equal(r.servicos.ganhoPorServico, 8);
  assert.equal(r.servicos.ganhoComAReceber, 9.06);
  // Combustível conta toda a receita do corre, fixo incluído.
  assert.equal(r.combustivel.receitaPorReal, 3.6);
  assert.equal(r.combustivel.receitaComAReceber, 4.9);
});

test("receita por categoria, melhor dia e cliente que mais pagou (só o que foi pago)", () => {
  const r = resumirSemana({
    ...vazio,
    receitas: [
      { tipo: "Entrega", valor_total: 80, quantidade: 10, status_pagamento: "pago", data_hora: em(7), cliente_id: "a", clientes: { nome: "App A" } },
      { tipo: "Gorjeta", valor_total: 15, quantidade: 3, status_pagamento: "pago", data_hora: em(11), cliente_id: "a", clientes: { nome: "App A" } },
      { tipo: "Fixo", valor_total: 100, quantidade: 1, status_pagamento: "pago", data_hora: em(9), cliente_id: "b", clientes: { nome: "Pizzaria" } },
      { tipo: "Entrega", valor_total: 500, quantidade: 50, status_pagamento: "pendente", data_hora: em(12), cliente_id: "c", clientes: { nome: "Central" } },
    ],
  });
  assert.deepEqual(
    r.receita.categorias.map((c) => [c.tipo, c.valor, c.quantidade]),
    [["Fixo", 100, 1], ["Entrega", 80, 10], ["Gorjeta", 15, 3]],
  );
  assert.deepEqual(r.melhorDia, { dia: 2, valor: 100 }); // quarta; o pendente de sábado não conta
  assert.deepEqual(r.clienteDestaque, { nome: "Pizzaria", valor: 100, parte: 51 });
});

test("um dia só e um cliente só: sem melhor dia nem cliente destaque", () => {
  const r = resumirSemana({
    ...vazio,
    receitas: [{ tipo: "Entrega", valor_total: 80, quantidade: 10, status_pagamento: "pago", data_hora: em(7), cliente_id: "a", clientes: { nome: "App A" } }],
  });
  assert.equal(r.melhorDia, null);
  assert.equal(r.clienteDestaque, null);
  assert.equal(r.receita.categorias.length, 1);
});

test("empate no melhor dia fica com o primeiro da semana", () => {
  const r = resumirSemana({
    ...vazio,
    receitas: [11, 8].map((dia) => ({ tipo: "Entrega", valor_total: 50, quantidade: 5, status_pagamento: "pago", data_hora: em(dia) })),
  });
  assert.deepEqual(r.melhorDia, { dia: 1, valor: 50 }); // terça antes de sexta
});

test("gorjeta não conta como serviço; entregas e corridas aparecem cada uma com a sua média", () => {
  const r = resumirSemana({
    ...vazio,
    receitas: [
      { tipo: "Entrega", valor_total: 80, quantidade: 10, status_pagamento: "pago", data_hora: em(7) },
      { tipo: "Corrida", valor_total: 45, quantidade: 3, status_pagamento: "pago", data_hora: em(8) },
      { tipo: "Corrida", valor_total: 15, quantidade: 1, status_pagamento: "pendente", data_hora: em(9) },
      { tipo: "Gorjeta", valor_total: 10, quantidade: 2, status_pagamento: "pago", data_hora: em(9) },
    ],
  });
  assert.equal(r.servicos.total, 14); // 10 entregas + 4 corridas; as 2 gorjetas ficam de fora
  assert.deepEqual(
    r.servicos.tipos.map((t) => [t.tipo, t.quantidade, t.mediaPaga]),
    [["Entrega", 10, 8], ["Corrida", 4, 15]],
  );
  assert.equal(r.servicos.aReceber, 1);
  assert.equal(r.servicos.ganhoPorServico, 9.62); // 125 pagos / 13 pagos
});

test("só gorjeta e fixo: nenhum bloco de serviços", () => {
  const r = resumirSemana({
    ...vazio,
    receitas: [
      { tipo: "Gorjeta", valor_total: 10, quantidade: 2, status_pagamento: "pago", data_hora: em(9) },
      { tipo: "Fixo", valor_total: 100, quantidade: 1, status_pagamento: "pago", data_hora: em(9) },
    ],
  });
  assert.equal(r.servicos, null);
  assert.equal(r.receita.corre, 110);
});
