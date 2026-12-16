// Histórico do odômetro (lib/quilometragem.ts). Rodar: npm run testar
import { test } from "node:test";
import assert from "node:assert/strict";
import { historicoPorMes, limitesDaLeitura, mediaPorDia, rodadoEntre, trechosDoOdometro } from "../lib/quilometragem.ts";

const leitura = (id, km, quando) => ({ id, km, registrado_em: new Date(quando).toISOString() });

// Sexta 20h, segunda 20h e quarta 20h (horário local).
const leituras = [
  leitura("a", 19000, "2026-12-11T20:00:00"),
  leitura("b", 19300, "2026-12-14T20:00:00"),
  leitura("c", 19500, "2026-12-16T20:00:00"),
];

test("trechos: da mais nova para a mais antiga, com km e dias desde a anterior", () => {
  const t = trechosDoOdometro(leituras);
  assert.deepEqual(
    t.map((x) => [x.leitura.id, x.rodado, x.dias]),
    [
      ["c", 200, 2],
      ["b", 300, 3],
      ["a", null, null],
    ],
  );
});

test("trecho que atravessa a virada da semana conta uma parte em cada uma", () => {
  // Semana de segunda 14/12 00h até segunda 21/12 00h.
  const semana = rodadoEntre(leituras, new Date(2026, 11, 14), new Date(2026, 11, 21));
  // Do trecho sex→seg (300 km em 72 h), 20 h caem na segunda: 300 × 20/72 ≈ 83. Mais os 200 seg→qua.
  assert.equal(semana, Math.round((300 * 20) / 72 + 200));
  const passada = rodadoEntre(leituras, new Date(2026, 11, 7), new Date(2026, 11, 14));
  assert.equal(passada, Math.round((300 * 52) / 72));
});

test("depois da última leitura não conta nada", () => {
  assert.equal(rodadoEntre(leituras, new Date(2026, 11, 17), new Date(2026, 11, 31)), 0);
});

test("média por dia: só o tempo medido entre leituras", () => {
  assert.equal(mediaPorDia(leituras, new Date(2026, 11, 20)), 100); // 500 km em 5 dias
  assert.equal(mediaPorDia([leituras[0]], new Date(2026, 11, 20)), null);
});

test("leituras no mesmo instante não quebram a conta", () => {
  const juntas = [leitura("x", 100, "2026-12-10T10:00:00"), leitura("y", 150, "2026-12-10T10:00:00")];
  assert.equal(rodadoEntre(juntas, new Date(2026, 11, 10), new Date(2026, 11, 11)), 50);
});

test("correção de uma leitura fica entre a anterior e a seguinte", () => {
  assert.deepEqual(limitesDaLeitura(leituras, "b"), { minimo: 19000, maximo: 19500 });
  assert.deepEqual(limitesDaLeitura(leituras, "c"), { minimo: 19300, maximo: null });
  assert.deepEqual(limitesDaLeitura(leituras, "a"), { minimo: 0, maximo: 19300 });
});

test("histórico por mês: mais recente primeiro, com o total do mês dividido por dias", () => {
  const virada = [
    leitura("n1", 1000, "2026-11-25T12:00:00"),
    leitura("n2", 1200, "2026-11-29T12:00:00"),
    leitura("d1", 1600, "2026-12-03T12:00:00"),
  ];
  const meses = historicoPorMes(virada, new Date(2026, 11, 10));
  assert.deepEqual(
    meses.map((m) => [m.nome, m.trechos.map((t) => t.leitura.id)]),
    [
      ["Dezembro", ["d1"]],
      ["Novembro", ["n2", "n1"]],
    ],
  );
  // 29/11 12h → 03/12 12h: 400 km em 4 dias; 1,5 dia em novembro (150 km) e 2,5 em dezembro (250 km).
  assert.equal(meses[1].rodado, 200 + 150);
  assert.equal(meses[0].rodado, 250);
  assert.equal(historicoPorMes(virada, new Date(2027, 0, 5))[0].nome, "Dezembro de 2026");
});
