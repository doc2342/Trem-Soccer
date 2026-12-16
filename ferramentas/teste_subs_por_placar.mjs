// Condições de troca e de ordem por diferença de gols (15/12, pedido de um amigo do dono): ganhando/perdendo por 2 ou mais e por 3 ou mais.
// A troca só acontece com o placar na condição, e acontece quando ele chega lá.
// Uso: node ferramentas/teste_subs_por_placar.mjs
import assert from "node:assert";
import { readFileSync } from "node:fs";
import { criarRng } from "../src/rng.js";
import { gerarOnze } from "../src/gerador.js";
import { FORMACOES } from "../src/escalacao.js";
import { prepararTime, simularPartida } from "../src/motor.js";

const nomes = JSON.parse(readFileSync(new URL("../dados/nomes.json", import.meta.url)));
const onze = (s, p, nivel) => gerarOnze(criarRng(s), FORMACOES["4-4-2"], { nivel, nomes, prefixoId: p + s + "_" });
const conta = { ganhando2: [0, 0], perdendo3: [0, 0] }; // [trocas feitas, vezes em que o placar chegou lá]
for (let n = 0; n < 200; n++) {
  for (const [cond, nivelA, nivelB] of [["ganhando2", 38, 22], ["perdendo3", 22, 38]]) { // time A bem mais forte (ou fraco): o placar abre
    const esc = onze(n, "a", nivelA), banco = onze(900 + n, "b", nivelA).filter(x => x.pos !== "GK").map(x => x.j), linha = esc.filter(x => x.pos !== "GK");
    const a = prepararTime({ nome: "A", escalacao: esc, banco, instrucoes: { substituicoes: [{ min: 1, sai: linha[9].j.id, entra: banco[0].id, cond }] } });
    const r = simularPartida(criarRng(n), a, prepararTime({ nome: "B", escalacao: onze(5000 + n, "c", nivelB) }));
    const g = [0, 0], margem = () => cond === "ganhando2" ? g[0] - g[1] : g[1] - g[0], alvo = +cond.slice(-1);
    let chegou = false, trocou = false;
    for (const l of r.narracao) {
      if (l.tipo === "substituicao" && l.time === 0 && /^Sai /.test(l.texto || "")) { assert.ok(margem() >= alvo, `${cond}: trocou com margem ${margem()} (jogo ${n})`); trocou = true; }
      if (l.resultado === "gol") { g[l.time]++; if (l.min < 90 && margem() >= alvo) chegou = true; }
    }
    if (trocou) conta[cond][0]++; if (chegou) conta[cond][1]++;
  }
}
for (const [c, [t, ch]] of Object.entries(conta)) assert.ok(t > 10 && t >= 0.8 * ch, `${c}: ${t} trocas em ${ch} jogos em que o placar chegou lá`);
console.log("ok:", JSON.stringify(conta));
