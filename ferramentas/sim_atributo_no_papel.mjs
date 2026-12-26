// Quanto cada atributo vale numa função, no motor da liga (T1, grade): o time A com a função em todos os jogadores da posição, esses jogadores
// +B num atributo, contra o mesmo A sem o reforço (mesmas sementes: a diferença é do atributo). Saldo de xG a mais por jogo (pró / contra).
// Serve para alinhar os pesosT1 de papeis.js ao que o motor paga (revisão dos zagueiros, 30/11).
// Uso: [B=18] [ATR=pos,mar] node ferramentas/sim_atributo_no_papel.mjs POS PAPEL ["FORMAÇÃO"] [jogos]
//   ex.: node ferramentas/sim_atributo_no_papel.mjs DC xerife "4-2-3-1" 1000
import { readFileSync } from "node:fs";
import { criarRng } from "../src/rng.js";
import { gerarOnze } from "../src/gerador.js";
import { FORMACOES } from "../src/escalacao.js";
import { IDX, ATRIBUTOS } from "../src/modelo.js";
import { prepararTime, simularPartida } from "../src/motor.js";

const [POS, PAPEL, FORMACAO = "4-2-3-1", NJ = "1000"] = process.argv.slice(2), N = +NJ, B = +process.env.B || 18;
const ATR = process.env.ATR ? process.env.ATR.split(",") : ATRIBUTOS.map(a => a.k).filter(k => !["ref", "um", "enc"].includes(k));
const nomes = JSON.parse(readFileSync(new URL("../dados/nomes.json", import.meta.url)));
const onzes = Array.from({ length: 40 }, (_, s) => ["a", "b"].map(p => gerarOnze(criarRng(5000 + s), FORMACOES[FORMACAO], { nivel: 30, nomes, prefixoId: p + s + "_", novos: true })))
  .map(([a, b]) => [POS === "SW" ? comLibero(a) : a.map(x => x.pos === POS ? { ...x, papel: PAPEL } : x), b]);
// SW não tem função (usa os pesos da posição): o primeiro zagueiro do time A vira líbero; use uma formação de 3 zagueiros (PAPEL: "-")
function comLibero(a) { let feito = false; return a.map(x => !feito && x.pos === "DC" ? (feito = true, { ...x, pos: "SW" }) : x); }
const jogo = (n, a, b) => {
  const ta = prepararTime({ nome: "A", escalacao: a }), tb = prepararTime({ nome: "B", escalacao: b }), casa = n % 2 === 0;
  const { xg } = casa ? simularPartida(criarRng(77 + n), ta, tb) : simularPartida(criarRng(77 + n), tb, ta);
  return casa ? xg : [xg[1], xg[0]];
};
const base = Array.from({ length: N }, (_, n) => jogo(n, ...onzes[n % 40]));
const linhas = [];
for (const k of ATR) {
  let pro = 0, contra = 0;
  for (let n = 0; n < N; n++) {
    const [a, b] = onzes[n % 40], forte = a.map(x => x.pos === POS ? { ...x, j: { ...x.j, at: x.j.at.map((v, i) => i === IDX[k] ? Math.min(50, v + B) : v) } } : x);
    const [f, c] = jogo(n, forte, b), [f0, c0] = base[n];
    pro += f - f0; contra += c0 - c;
  }
  linhas.push({ k, s: (pro + contra) / N, p: pro / N, c: contra / N });
  console.error(`${new Date().toLocaleTimeString("pt-BR")} ${linhas.length}/${ATR.length} ${k}`); // progresso (stderr), para saber quanto falta
}
linhas.sort((x, y) => y.s - x.s);
console.log(`${POS} ${PAPEL} no ${FORMACAO}, ${N} jogos por atributo, +${B}: saldo de xG a mais por jogo (pró / contra)`);
for (const l of linhas) console.log(l.k.padEnd(5) + `${l.s.toFixed(3)}  (${l.p.toFixed(3)} / ${l.c.toFixed(3)})`);
console.log("JSON " + JSON.stringify(Object.fromEntries(linhas.map(l => [l.k, +l.s.toFixed(4)]))));
