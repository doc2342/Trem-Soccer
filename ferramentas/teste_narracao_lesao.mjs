// Narração da lesão (22/12): o texto diz o que houve e as telas acham o lesionado certo (último nome do texto).
// Uso: node ferramentas/teste_narracao_lesao.mjs
import assert from "node:assert";
import { readFileSync } from "node:fs";
import { criarRng } from "../src/rng.js";
import { gerarOnze } from "../src/gerador.js";
import { FORMACOES } from "../src/escalacao.js";
import { prepararTime, simularPartida, CONFIG } from "../src/motor.js";
import { eventosDoResumo } from "../src/ui-relatorio.js";

const nomes = JSON.parse(readFileSync(new URL("../dados/nomes.json", import.meta.url)));
const onze = (s, p) => gerarOnze(criarRng(s), FORMACOES["4-2-3-1"], { nivel: 30, nomes, prefixoId: p, novos: true });
CONFIG.lesao *= 8; // mais lesões por jogo, para o teste ser curto
let total = 0; const textos = [];
for (let n = 0; n < 60; n++) {
  const a = onze(n, "a"), b = onze(1000 + n, "b");
  const r = simularPartida(criarRng(n), prepararTime({ nome: "A", escalacao: a }), prepararTime({ nome: "B", escalacao: b }));
  const nomeDe = id => (r.jogadores[id] || {}).nome || [...a, ...b].map(x => x.jogador || x.j || x).find(j => j.id === id).nome;
  const lados = eventosDoResumo(r.narracao);
  for (const t of [0, 1]) {
    const achados = lados[t].filter(e => e.tipo === "lesao").map(e => e.quem);
    assert.deepEqual(achados, r.lesoes.filter(l => l.time === t).map(l => nomeDe(l.id)), `jogo ${n}, time ${t}`);
    total += achados.length;
  }
  textos.push(...r.narracao.filter(l => l.tipo === "lesao").map(l => l.texto));
}
assert.ok(total > 50, "poucas lesões no teste: " + total);
assert.ok(!textos.some(t => /undefined|se machuca/.test(t)), "texto antigo ou quebrado");
// partidas já gravadas com o texto antigo continuam certas
const velho = texto => eventosDoResumo([{ time: 0, tipo: "lesao", min: 10, texto }])[0][0].quem;
assert.equal(velho("{0:Ana} recua para {0:Rafael}. Ele se machuca e não continua."), "Rafael");
assert.equal(velho("Falta de {1:Zé} em {0:Rafael}, que se machuca e não continua."), "Rafael");
if (process.argv[2]) console.log(textos.slice(0, +process.argv[2]).join("\n"));
console.log(`narração da lesão: ok (${total} lesões)`);
