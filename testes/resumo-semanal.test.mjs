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
  assert.deepEqual(r.receita, { total: 160, corre: 150, pessoal: 10 });
  assert.deepEqual(r.despesa, { total: 70, corre: 30, pessoal: 40 });
  assert.equal(r.pendentes, 20);
  assert.deepEqual(r.semLancamento, [4, 5, 6]); // sex, sáb, dom
  assert.equal(r.entregas.total, 17);
  assert.equal(r.entregas.diasTrabalhados, 2);
  assert.ok(r.km && r.km.total > 250 && r.km.total < 300);
  assert.equal(r.km.ate, null);
  assert.equal(r.combustivel.receitaPorReal, 5);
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
