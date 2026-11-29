// Confere o texto das mensagens automáticas da caixa de entrada (src/ui-caixa.js, corpoDe). Uso: node ferramentas/teste_ui_caixa.mjs
// O módulo importa o banco (Supabase pela CDN); aqui ele é trocado por um vazio numa cópia temporária.
import assert from "node:assert";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
const src = new URL("../src/", import.meta.url);
let codigo = fs.readFileSync(new URL("ui-caixa.js", src), "utf8").replace('import * as B from "./banco.js";', "const B = {};");
codigo = codigo.replace(/from "\.\/([a-z]+\.js)"/g, (_, f) => `from "${new URL(f, src).href}"`);
const tmp = path.join(os.tmpdir(), `ui-caixa-${process.pid}.mjs`); fs.writeFileSync(tmp, codigo);
const { corpoDe } = await import(pathToFileURL(tmp).href); fs.unlinkSync(tmp);

const cPor = { 1: { id: 1, nome: "Trem Fantasma" }, 2: { id: 2, nome: "Aurora" } }, ctx = { clube: cPor[1], cPor };
const at = v => Array(22).fill(v);
let t = corpoDe({ tipo: "base", dados: { origem: "virada", itens: [{ id: 10, nome: "Fulano", pos: "AMC", idade: 16, at: at(40) }, { id: 11, nome: "Ciclano", pos: "DC", idade: 17 }] } }, ctx);
assert.match(t, /Estes 2 jovens subiram/); assert.match(t, /jogador\.html\?id=10/); assert.match(t, /16 anos, nota \d/); assert.match(t, /data-cx-ir="base:juvenis"/);
t = corpoDe({ tipo: "base", dados: { origem: "peneira", itens: [{ id: 12, nome: "Beltrano", pos: "ST", idade: 15 }] } }, ctx);
assert.match(t, /Este jovem foi aprovado na peneira/);
// posição desconhecida ou registro antigo: sem nota, sem erro
t = corpoDe({ tipo: "base", dados: { origem: "virada", itens: [{ id: 13, nome: "Velho", pos: "XX", idade: 16, at: at(40) }] } }, ctx);
assert.match(t, /16 anos\)/);
t = corpoDe({ tipo: "transf", dados: { lado: "chegou", jogador_id: 20, jogador: "Craque", pos: "ST", de: 2, valor: 1500 } }, ctx);
assert.match(t, /vindo do Aurora por 1,50\smi/);
t = corpoDe({ tipo: "transf", dados: { lado: "saiu", jogador_id: 20, jogador: "Craque", pos: "ST", para: null } }, ctx);
assert.match(t, /foi dispensado/);
t = corpoDe({ tipo: "proposta", dados: { estado: "pendente", jogador: "Alvo", comprador: 2, valor: 800, salario: 40, temporadas: 2 } }, ctx);
assert.match(t, /O Aurora ofereceu 800\smil por/); assert.match(t, /2 temporadas/);
t = corpoDe({ tipo: "financas", dados: { itens: [{ tipo: "tv", valor: 300, descricao: "Cota de TV" }, { tipo: "salarios", valor: -350 }] } }, ctx);
assert.match(t, /Receitas/); assert.match(t, /Despesas/); assert.match(t, /-50\smil/);
// treino: o mesmo jogador duas vezes no dia vira uma linha (primeiro antes, último depois)
const meio = [51, 52, ...at(50).slice(2)], fim = [51, 53, ...at(50).slice(2)];
t = corpoDe({ tipo: "treino", dados: { itens: [{ id: 40, nome: "Treinado", pos: "DR", antes: at(50), depois: meio }, { id: 40, nome: "Treinado", pos: "DR", antes: meio, depois: fim }] } }, ctx);
assert.equal(t.match(/jogador\.html\?id=40/g).length, 1); assert.match(t, /\+1 Reflexos, \+3 Um contra um/); assert.match(t, /nota \d/);
// mensagem de dirigente: texto escapado
t = corpoDe({ tipo: "dirigente", corpo: "oi <script>x</script>" }, ctx);
assert.ok(!t.includes("<script>")); assert.match(t, /&lt;script&gt;/);
console.log("ui-caixa: ok");
