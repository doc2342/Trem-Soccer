// Dois cobradores de falta (30/11): a direta é do cobrador de "falta", a levantada na área do de "faltaArea"; tática sem faltaArea
// (as partidas de antes, na reprise) segue com o cobrador da direta levantando também.
// Uso: node ferramentas/teste_falta_area.mjs
import assert from "node:assert";
import { readFileSync } from "node:fs";
import { criarRng } from "../src/rng.js";
import { gerarOnze } from "../src/gerador.js";
import { FORMACOES } from "../src/escalacao.js";
import { prepararTime, simularPartida } from "../src/motor.js";

const nomes = JSON.parse(readFileSync(new URL("../dados/nomes.json", import.meta.url)));
const onze = s => gerarOnze(criarRng(s), FORMACOES["4-4-2"], { nivel: 30, nomes, prefixoId: "p" + s + "_" });
// conta por cobrador; quem sai lesionado ou expulso deixa a vez para o automático, por isso a regra é "quase todas", não "todas"
const quase = (m, id) => (m.get(id) || 0) >= 0.9 * [...m.values()].reduce((s, v) => s + v, 0);
function faltas(N, cobradores) {
  const direta = new Map(), area = new Map(), soma = (m, id) => m.set(id, (m.get(id) || 0) + 1);
  for (let n = 0; n < N; n++) {
    const esc = onze(100), linha = esc.filter(x => x.pos !== "GK"), c = cobradores(linha);
    const a = prepararTime({ nome: "A", escalacao: esc, instrucoes: { cobradores: c } }), b = prepararTime({ nome: "B", escalacao: onze(500 + n) });
    for (const l of simularPartida(criarRng(n), a, b).lances) if (l.time === 0 && l.tipo === "falta") soma(l.criador === l.finalizador ? direta : area, l.criador);
  }
  return { direta, area };
}
const linha0 = onze(100).filter(x => x.pos !== "GK"), X = linha0[0].j.id, Y = linha0[1].j.id;
const novo = faltas(150, () => ({ falta: [X], faltaArea: [Y] }));
assert.ok(novo.direta.size && novo.area.size, "houve falta direta e levantada");
assert.ok(quase(novo.direta, X), "a direta é do cobrador de falta");
assert.ok(quase(novo.area, Y), "a levantada é do cobrador de faltaArea");
const antigo = faltas(150, () => ({ falta: [X] }));
assert.ok(quase(antigo.area, X), "sem faltaArea, o da direta levanta também (como era)");
console.log("ok: direta", novo.direta.get(X), "· área", novo.area.get(Y), "· antiga", antigo.area.get(X));
