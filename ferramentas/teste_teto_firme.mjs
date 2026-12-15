// O teto segura (14/12): a sessão que cruza o limite paga o excesso, quem já não tem atributo para pagar não sobe mais, e a marca do
// limite (o "sim" do LIM) não pisca. Antes, 397 de 400 jogadores passavam do teto (até 3,5 pontos) e ~1 em 7 piscava.
// Uso: node ferramentas/teste_teto_firme.mjs
import assert from "node:assert";
import { readFileSync } from "node:fs";
import { criarRng } from "../src/rng.js";
import { gerarOnze } from "../src/gerador.js";
import { FORMACOES } from "../src/escalacao.js";
import { notaDeTeto } from "../src/modelo.js";
import { treinar, tetoDaNota, folgaDoTeto } from "../src/treino.js";

const nomes = JSON.parse(readFileSync(new URL("../dados/nomes.json", import.meta.url)));
let total = 0, chegaram = 0, piscam = 0, passam = 0;
for (let s = 0; s < 15; s++) for (const x of gerarOnze(criarRng(s), FORMACOES["4-4-2"], { nivel: 30, nomes, prefixoId: "t" + s + "_" })) {
  // talento que deixa o teto logo acima da nota de hoje: ele chega em poucas rodadas e passa o resto no teto
  const j = { ...x.j, idade: 20, pts: x.j.at.map(() => 0) }, tal = Math.round((notaDeTeto(j) + 0.6 - 23) / 0.2), lim = tetoDaNota(tal) + folgaDoTeto(j.id, tal);
  let marca = "";
  for (let r = 0; r < 40; r++) {
    const o = treinar(j, { tal, ct: 3, jogou: true }); if (!o) break;
    j.at = o.at; j.pts = o.pts; marca += o.noTeto ? "S" : ".";
    if (notaDeTeto(j) > lim + 1e-9) passam++;
  }
  total++; const i = marca.indexOf("S"); if (i >= 0) chegaram++; if (i >= 0 && marca.slice(i).includes(".")) piscam++;
}
assert.ok(chegaram > 0.9 * total, `quase todos chegam ao teto (${chegaram} de ${total})`);
assert.strictEqual(passam, 0, "ninguém passa do teto");
assert.strictEqual(piscam, 0, "a marca do limite não pisca");
console.log(`ok: ${chegaram} de ${total} chegaram ao teto, nenhum passou, nenhum piscou`);
