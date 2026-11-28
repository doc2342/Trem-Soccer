// Tamanho da narração por tipo de lance (caracteres, sem as marcas {0:Nome}), regras da T1 com a grade. Meta (ge, 4 jogos da Champions):
// lance comum mediana 71; chance mediana 111 e p90 162; gol 150 a 200. Uso: node ferramentas/sim_narracao.mjs [jogos] [exemplos por tipo]
import { readFileSync } from "node:fs";
import { criarRng } from "../src/rng.js"; import { gerarElenco } from "../src/gerador.js"; import { taticaBot } from "../src/bot.js";
import { prepararTime, simularPartida, CONFIG } from "../src/motor.js";
if (process.env.NARRAR) Object.assign(CONFIG.gradeValores.narrar, JSON.parse(process.env.NARRAR)); // ex.: NARRAR='{"passos":1,"passosChance":2}'
const nomes = JSON.parse(readFileSync(new URL("../dados/nomes.json", import.meta.url))), N = +process.argv[2] || 40, EX = +process.argv[3] || 0;
const limpo = t => t.replace(/\{[01?]:([^}]*)\}/g, "$1"), por = {}, ex = {};
for (let k = 0; k < N; k++) {
  const a = taticaBot(gerarElenco(criarRng(10 + k), { nivel: 34, nomes, prefixoId: "a" + k })), b = taticaBot(gerarElenco(criarRng(500 + k), { nivel: 34, nomes, prefixoId: "b" + k }));
  const p = simularPartida(criarRng(k), prepararTime({ nome: "A", ...a }), prepararTime({ nome: "B", ...b }));
  for (const l of p.lances) { if (!l.texto) continue; const tipo = l.resultado === "gol" ? "CHUTE gol" : "CHUTE outro", t = limpo(l.texto); (por[tipo] = por[tipo] || []).push(t.length); if (EX && (ex[tipo] = ex[tipo] || []).length < EX && k % 5 === 1) ex[tipo].push(t); }
  for (const e of p.eventos) { if (!e.texto) continue; const t = limpo(e.texto); (por[e.tipo] = por[e.tipo] || []).push(t.length); if (EX && (ex[e.tipo] = ex[e.tipo] || []).length < EX && k % 7 === 3) ex[e.tipo].push(t); }
}
const q = (v, f) => { const s = [...v].sort((x, y) => x - y); return s[Math.floor(f * (s.length - 1))]; };
console.log(`${N} jogos · tipo: quantos por jogo | mediana | p90 | máx`);
for (const [t, v] of Object.entries(por).sort((x, y) => y[1].length - x[1].length)) console.log(`${t.padEnd(12)} ${(v.length / N).toFixed(1).padStart(5)} | ${String(q(v, .5)).padStart(4)} | ${String(q(v, .9)).padStart(4)} | ${Math.max(...v)}`);
for (const [t, l] of Object.entries(ex)) { console.log(`\n== ${t}`); l.forEach(x => console.log(`(${x.length}) ${x}`)); }
