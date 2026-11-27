// Lesão em dias de calendário (dono, 27/11): perde os jogos do clube que começam antes de passarem os dias; sem agenda, a tabela antiga.
// Uso: node ferramentas/teste_lesao_em_dias.mjs
import assert from "node:assert";
import { jogosNaLesao, jogosFora } from "../src/rodada.js";
const D = 86400000, t0 = Date.UTC(2026, 10, 29, 20), agenda = [1, 2, 4, 6, 7, 8, 9, 11].map(d => t0 + d * D); // dom, seg, qua, sex…
assert.equal(jogosNaLesao(0.5, agenda, t0), 1, "pancada de meio dia: ainda perde 1 jogo");
assert.equal(jogosNaLesao(3, agenda, t0), 2, "3 dias: os jogos dos dias 1 e 2");
assert.equal(jogosNaLesao(10, agenda, t0), 7, "10 dias: 7 jogos com 4 por semana");
assert.equal(jogosNaLesao(30, agenda, t0), agenda.length, "mais longa que a agenda: perde o que falta");
assert.equal(jogosNaLesao(30, [], t0), 1, "sem jogos pela frente (fim de temporada): 1");
for (const d of [1, 5, 15, 40]) assert.equal(jogosNaLesao(d, null, t0), jogosFora(d), "sem agenda: tabela antiga");
console.log("lesão em dias: ok");
