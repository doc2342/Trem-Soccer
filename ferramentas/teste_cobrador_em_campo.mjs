// Quem sofreu a falta cobra, mas só se ainda estiver em campo (14/12): na partida 16118 o Bolaño foi substituído entre a falta e a
// cobrança e cobrou mesmo assim (o dirigente achou que tinha 12 em campo). Aqui as trocas caem a cada minuto do 2º tempo e
// nenhum lance pode ter quem já saiu cobrando a falta.
// SEMENTES: as partidas em que o motor antigo errava (achadas em 2000 jogos, 14/12). Se o motor mudar e o teste ficar sem
// pegar o caso, refaça a busca com mais jogos (troque SEMENTES por 0..1999 e veja quais falham com a linha antiga do motor).
// Uso: node ferramentas/teste_cobrador_em_campo.mjs
import assert from "node:assert";
import { readFileSync } from "node:fs";
import { criarRng } from "../src/rng.js";
import { gerarOnze } from "../src/gerador.js";
import { FORMACOES } from "../src/escalacao.js";
import { prepararTime, simularPartida } from "../src/motor.js";

const nomes = JSON.parse(readFileSync(new URL("../dados/nomes.json", import.meta.url)));
const onze = (s, p) => gerarOnze(criarRng(s), FORMACOES["4-4-2"], { nivel: 30, nomes, prefixoId: p + s + "_" });
const nomeDe = (t, txt) => (txt.match(new RegExp(`Sai \\{${t}:([^}]+)\\}`)) || [])[1];
let trocas = 0, cobrancas = 0;
const SEMENTES = [369, 560, 791, 808, 886, 1051, 1324, 1923];
for (const n of SEMENTES) {
  const esc = onze(n, "a"), banco = onze(1000 + n, "b").filter(x => x.pos !== "GK").map(x => x.j);
  const linha = esc.filter(x => x.pos !== "GK");
  // três trocas em minutos sorteados do 2º tempo, sempre de quem mais sofre falta (meias e atacantes)
  const m0 = 46 + (n % 40), subs = [0, 1, 2].map(k => ({ min: m0 + k, sai: linha[9 - k].j.id, entra: banco[k].id }));
  const a = prepararTime({ nome: "A", escalacao: esc, banco, instrucoes: { substituicoes: subs } });
  const b = prepararTime({ nome: "B", escalacao: onze(5000 + n, "c") });
  const sairam = new Set();
  for (const l of simularPartida(criarRng(n), a, b).narracao) {
    const txt = l.texto || "";
    if (l.tipo === "substituicao" && l.time === 0) { const s = nomeDe(0, txt), e = (txt.match(/entra \{0:([^}]+)\}/) || [])[1]; if (s) { sairam.add(s); trocas++; } sairam.delete(e); continue; } // entrou um xará: o nome volta a valer
    for (const s of sairam) {
      if (txt.includes(`{0:${s}} cobra a falta`)) cobrancas++;
    }
  }
}
assert.ok(trocas >= 2 * SEMENTES.length, `houve trocas (${trocas})`);
assert.strictEqual(cobrancas, 0, `${cobrancas} cobranças de falta por quem já tinha saído`);
console.log("ok:", trocas, "trocas, ninguém de fora cobrou falta");
