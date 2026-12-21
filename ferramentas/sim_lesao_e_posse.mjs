// Lesão e posse (pedido do dono, 20/12, queixa do Candal FC): o motor sorteia a lesão em cada duelo para quem está com a bola.
// Mede se o estilo que fica mais com a bola se machuca mais: o time A muda a instrução, o B joga no padrão; mesmas sementes e elencos.
// Uso: [ESTILO=posse] node ferramentas/sim_lesao_e_posse.mjs [jogos]
import { readFileSync } from "node:fs";
import { criarRng } from "../src/rng.js";
import { gerarOnze } from "../src/gerador.js";
import { FORMACOES } from "../src/escalacao.js";
import { prepararTime, simularPartida, INSTRUCOES_PADRAO } from "../src/motor.js";

const N = +(process.argv[2] || 2000);
const nomes = JSON.parse(readFileSync(new URL("../dados/nomes.json", import.meta.url)));
const onzes = Array.from({ length: 40 }, (_, s) => ["a", "b"].map(p => gerarOnze(criarRng(5000 + s), FORMACOES["4-2-3-1"], { nivel: 30, nomes, prefixoId: p + s + "_", novos: true })));
const ESTILOS = {
  padrao: {},
  posse: { passe: "curto", finalizar: "area" },
  direto: { passe: "longo", finalizar: "longe" },
  ofensivo: { mentalidade: 2 },
  retranca: { mentalidade: -2, contraAtaque: true },
  pressao: { pressao: 2, aoPerder: "pressionar" },
};
console.log(`${N} jogos por estilo, A com o estilo x B no padrão (4-2-3-1, nível 30)`);
console.log("estilo".padEnd(10) + "posse A  lesões A/jogo  lesões B/jogo  A÷B");
for (const [nome, instr] of Object.entries(ESTILOS).filter(([k]) => !process.env.ESTILO || k === process.env.ESTILO)) { // ESTILO=posse: só um (para rodar em paralelo)
  let posse = 0, la = 0, lb = 0;
  for (let n = 0; n < N; n++) {
    const [a, b] = onzes[n % 40], casa = n % 2 === 0;
    const ta = prepararTime({ nome: "A", escalacao: a, instrucoes: { ...INSTRUCOES_PADRAO, ...instr } }), tb = prepararTime({ nome: "B", escalacao: b });
    const r = casa ? simularPartida(criarRng(77 + n), ta, tb) : simularPartida(criarRng(77 + n), tb, ta), ia = casa ? 0 : 1;
    const pa = r.estat[ia].posse, pb = r.estat[1 - ia].posse; posse += pa / ((pa + pb) || 1);
    for (const l of r.lesoes) l.time === ia ? la++ : lb++;
  }
  console.log(nome.padEnd(10) + `${(100 * posse / N).toFixed(1)}%    ${(la / N).toFixed(3)}          ${(lb / N).toFixed(3)}          ${(la / Math.max(1, lb)).toFixed(2)}`);
}
