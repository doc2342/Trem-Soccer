// Função automática (dono, 27/11): sem papel escolhido, o jogador do dirigente joga no melhor papel da posição; o padrão escolhido fica.
// Uso: node ferramentas/teste_funcao_automatica.mjs
import assert from "node:assert";
import { readFileSync } from "node:fs";
import { criarRng } from "../src/rng.js";
import { gerarElenco } from "../src/gerador.js";
import { papelAutomatico, melhorPapel } from "../src/bot.js";
import { taticaDoDirigente } from "../src/rodada.js";
import { papeisDaPosicao, notaNoPapel, PAPEL_PADRAO } from "../src/papeis.js";
import { FORMACOES } from "../src/escalacao.js";

const nomes = JSON.parse(readFileSync(new URL("../dados/nomes.json", import.meta.url)));
const elenco = gerarElenco(criarRng(7), { nivel: 36, nomes, prefixoId: "j" });
let trocou = 0;
for (const j of elenco) for (const pos of ["DR", "MC", "FC", "SC", "AMC"]) {
  const lista = papeisDaPosicao(pos), auto = papelAutomatico(j, pos) || PAPEL_PADRAO[pos], m = melhorPapel(j, pos);
  if (!lista.length) continue;
  assert.ok(lista.includes(auto));
  assert.ok(notaNoPapel(j, pos, auto) >= notaNoPapel(j, pos, PAPEL_PADRAO[pos]), "o automático nunca rende menos que o padrão");
  assert.ok(m.nota >= notaNoPapel(j, pos, auto) - 1e-9, "o melhor papel é o teto");
  if (auto !== PAPEL_PADRAO[pos]) { trocou++; assert.ok(notaNoPapel(j, pos, auto) >= notaNoPapel(j, pos, PAPEL_PADRAO[pos]) + 2, "só troca com 2 pontos a mais"); }
  // folga: quem já jogou num papel fica nele se o melhor não render 2 a mais
  const outro = lista.find(p => p !== m.papel);
  if (outro && m.nota < notaNoPapel(j, pos, outro) + 2) assert.equal(papelAutomatico({ ...j, papelJogado: outro }, pos) || PAPEL_PADRAO[pos], outro);
}
assert.ok(trocou > 0, "algum jogador sai do padrão");
// tática do dirigente: vazio = automático; o padrão escolhido continua padrão
const vagas = FORMACOES["4-4-2"], jog = vagas.map((_, i) => elenco[i].id);
const t1 = taticaDoDirigente({ vagas, jog, papeis: vagas.map(() => null) }, elenco);
t1.escalacao.forEach(x => assert.equal(x.papel, papelAutomatico(x.j, x.pos)));
const t2 = taticaDoDirigente({ vagas, jog, papeis: vagas.map(p => PAPEL_PADRAO[p] || null) }, elenco);
t2.escalacao.forEach(x => assert.equal(x.papel || null, PAPEL_PADRAO[x.pos] || null));
console.log("função automática: ok");
