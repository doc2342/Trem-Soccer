// Confere o playoff da segunda divisão (desde a T14): preliminar 3x6 e 4x5 em jogo único, semifinal e final em ida e volta com agregado.
// Uso: node ferramentas/teste_playoff.mjs
import assert from "node:assert";
import { proximaFaseDosPlayoffs, vencedorDoGrupo, pontosDoTecnicoGeral } from "../src/rodada.js";
import { movimentos } from "../src/virada.js";
import { criarRng } from "../src/rng.js";
import { classificacaoFinal } from "../src/rodada.js";

// grupo B com 8 clubes; o clube de número menor vence todos os de número maior: a tabela sai 1, 2, ..., 8. Um grupo da A não entra.
const clubes = [...[1, 2, 3, 4, 5, 6, 7, 8].map(id => ({ id, nome: "Clube " + id, grupo: "B", divisao: 2 })), { id: 9, nome: "A1", grupo: "A", divisao: 1 }, { id: 10, nome: "A2", grupo: "A", divisao: 1 }];
const partidas = [], resultados = [];
const jogo = (fase, casa, fora, gc, gf, rodada = 1, grupo = "B") => { const id = partidas.length + 1; partidas.push({ id, grupo, fase, rodada, casa, fora }); if (gc != null) resultados.push({ partida_id: id, gols_casa: gc, gols_fora: gf }); return id; };
let r = 0;
for (let a = 1; a <= 8; a++) for (let b = a + 1; b <= 8; b++) { jogo("liga", a, b, 1, 0, 1 + (r % 14)); jogo("liga", b, a, 0, 1, 1 + ((r + 7) % 14)); r++; }
const proxima = () => proximaFaseDosPlayoffs({ clubes, partidas, resultados });
const lados = x => x.jogos.map(j => `${j.fase}/${j.rodada}/e${j.etapa} ${j.casa}x${j.fora}`).join(", ");
const cria = x => x.jogos.map(j => jogo(j.fase, j.casa, j.fora, null, null, j.rodada));
const resultado = (id, gc, gf) => resultados.push({ partida_id: id, gols_casa: gc, gols_fora: gf });

// a liga do grupo ainda em jogo: nada
const pendente = jogo("liga", 9, 10, null, null, 1, "A"); // a Série A ainda jogando não segura o grupo B
assert.equal(lados(proxima()), "pre/15/e0 3x6, pre/15/e0 4x5");
let ids = cria(proxima());
assert.match(proxima().erro, /Ainda em jogo: B/);
resultado(ids[0], 1, 1); // 3x6 empata: passa o mandante (3)
resultado(ids[1], 0, 2); // 5 vence o 4 fora
assert.equal(lados(proxima()), "semi/16/e1 5x1, semi/17/e2 1x5, semi/16/e1 3x2, semi/17/e2 2x3");
ids = cria(proxima());
resultado(ids[0], 2, 0); resultado(ids[1], 1, 0); // 5 x 1: 2x0 na ida, 1x0 na volta para o 1 → agregado 2x1, passa o 5
resultado(ids[2], 1, 0); resultado(ids[3], 1, 0); // 3 x 2: 1x1 no agregado → passa a melhor campanha (2)
assert.equal(lados(proxima()), "final/18/e3 5x2, final/19/e4 2x5");
ids = cria(proxima());
assert.equal(vencedorDoGrupo(partidas, resultados, "B"), null);
resultado(ids[0], 3, 1); resultado(ids[1], 2, 0); // agregado 3x3 → o 2 (melhor campanha, mandante da volta)
assert.equal(vencedorDoGrupo(partidas, resultados, "B"), 2);
assert.match(proxima().erro, /já foram todos criados/);
resultados.push({ partida_id: pendente, gols_casa: 0, gols_fora: 0 });

// ---------- dois grupos (B e C): o 1º de cada um sobe direto e o playoff é um só, em 6 etapas ----------
{ const cl = [], ps = [], rs = [], poe = (grupo, fase, rodada, casa, fora, gc, gf) => { const id = ps.length + 1; ps.push({ id, grupo, fase, rodada, casa, fora }); if (gc != null) rs.push({ partida_id: id, gols_casa: gc, gols_fora: gf }); return id; };
  // A: 1 a 12; B: 21 a 28; C: 31 a 38. O número menor vence todos: a tabela sai em ordem. No C cada vitória é por 2, então com a mesma posição o C tem a melhor campanha
  const monta = (g, divisao, base, n, gols) => { for (let i = 1; i <= n; i++) cl.push({ id: base + i, nome: g + i, grupo: g, divisao });
    let k = 0; for (let a = 1; a <= n; a++) for (let b = a + 1; b <= n; b++) { poe(g, "liga", 1 + k % (2 * n - 2), base + a, base + b, gols, 0); poe(g, "liga", 1 + (k + n - 1) % (2 * n - 2), base + b, base + a, 0, gols); k++; } };
  monta("A", 1, 0, 12, 1); monta("B", 2, 20, 8, 1); monta("C", 2, 30, 8, 2);
  const fase = () => proximaFaseDosPlayoffs({ clubes: cl, partidas: ps, resultados: rs }), ver = x => x.erro || x.jogos.map(j => `${j.grupo} ${j.fase}/${j.rodada}/e${j.etapa} ${j.casa}x${j.fora}`).join(", ");
  const joga = placares => fase().jogos.forEach((j, i) => poe(j.grupo, j.fase, j.rodada, j.casa, j.fora, ...placares[i]));
  const aberto = rs.pop(); assert.match(ver(fase()), /Ainda em jogo: C/); rs.push(aberto); // um grupo só não começa sem o outro
  assert.equal(ver(fase()), "B pre/15/e0 23x36, B pre/15/e0 24x35, B pre/15/e0 33x26, B pre/15/e0 34x25");
  joga([[0, 1], [1, 1], [2, 0], [0, 3]]); // passam 36 (fora), 24 (empate em casa), 33 e 25 (fora)
  assert.equal(ver(fase()), "B pre/16/e1 33x24, B pre/16/e1 25x36"); // cada lado: o 3º de um grupo cruza com o 4º do outro
  joga([[1, 0], [0, 1]]); // passam 33 e 36
  assert.equal(ver(fase()), "B semi/18/e2 33x22, B semi/19/e3 22x33, B semi/18/e2 36x32, B semi/19/e3 32x36"); // o 2º pega o caminho do 3º do outro grupo
  joga([[1, 0], [1, 0], [0, 1], [0, 0]]); // 22 passa no agregado empatado; 32 vence
  assert.equal(ver(fase()), "B final/20/e4 22x32, B final/21/e5 32x22"); // dois 2ºs: os mesmos pontos, e o saldo maior decide a volta em casa
  assert.throws(() => movimentos({ rng: criarRng(3), clubes: cl, grupos: gruposDe(), partidas: ps, resultados: rs }), /Falta a final/);
  joga([[2, 0], [1, 0]]); // 2x1 para o 22
  assert.match(ver(fase()), /já foram todos criados/);
  function gruposDe() { const g = {}; classificacaoFinal(cl, ps, rs).forEach(l => (g[l.grupo] = g[l.grupo] || []).push(l)); return g; }
  const m = movimentos({ rng: criarRng(3), clubes: cl, grupos: gruposDe(), partidas: ps, resultados: rs });
  assert.deepEqual(m.lista.filter(x => !x.caiu).map(x => x.clube_id).sort(), [21, 22, 31]);
  assert.deepEqual([21, 31, 22, 1, 32, 10].map(id => m.destino[id]), ["campeão", "campeão", "subiu", "campeão", "ficou", "caiu"]);
  const depois = Object.fromEntries(cl.map(c => [c.id, c.grupo])), conta = {}; m.lista.forEach(x => { depois[x.clube_id] = x.grupo; }); Object.values(depois).forEach(g => { conta[g] = (conta[g] || 0) + 1; });
  assert.deepEqual(conta, { A: 12, B: 8, C: 8 }); // a pirâmide não muda de tamanho
  const pts = pontosDoTecnicoGeral({ linhas: classificacaoFinal(cl, ps, rs), partidas: ps, resultados: rs, donos: new Set(cl.map(c => c.id)) });
  assert.ok(pts[21] === pts[31] && pts[31] === pts[22] && pts[22] > pts[32] && pts[32] > pts[33]); // campeões e vencedor do playoff, vice, semifinalista
}
console.log("playoff ok");
