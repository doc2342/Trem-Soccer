// Confere o supabase/189_funcao_da_t1.sql num Postgres em memória (PGlite) e a redistribuição de src/papeis.js.
// Uso: node ferramentas/teste_funcao_da_t1_sql.mjs
import assert from "node:assert";
import fs from "node:fs";
import { readFileSync } from "node:fs";
import { criarRng } from "../src/rng.js";
import { gerarElenco } from "../src/gerador.js";
import { comNovos, notaBruta } from "../src/modelo.js";
import { redistribuirPorPapel, papeisDaPosicao, notaNoPapel, sortearPapel, TETO_DA_FUNCAO, perfilDaFuncao, TETO_MAXIMO_DA_FUNCAO } from "../src/papeis.js";

// redistribuição: soma igual, teto, nota na posição igual (±0,05), nota na função não cai
const nomes = JSON.parse(readFileSync(new URL("../dados/nomes.json", import.meta.url)));
for (const j0 of gerarElenco(criarRng(3), { nivel: 36, nomes, prefixoId: "r" })) {
  const j = { ...j0, at: comNovos(j0) };
  for (const p of papeisDaPosicao(j.pos)) {
    const at = redistribuirPorPapel(j.at, j.pos, p), soma = a => a.reduce((x, y) => x + y, 0);
    assert.equal(soma(at), soma(j.at));
    assert.ok(at.every((v, i) => Math.abs(v - j.at[i]) <= TETO_DA_FUNCAO && v >= 1 && v <= 50));
    assert.ok(Math.abs(notaBruta(at, j.pos) - notaBruta(j.at, j.pos)) <= 0.05 + 1e-9);
    assert.ok(notaNoPapel({ ...j, at }, j.pos, p) >= notaNoPapel(j, j.pos, p) - 1e-9);
  }
  assert.ok(papeisDaPosicao(j.pos).length === 0 || papeisDaPosicao(j.pos).includes(sortearPapel(criarRng(1), j.pos)));
  // regra final (28/11): na função escolhida rende a nota de hoje, nota na posição igual, até ±15, e quem já rende não muda
  for (const p of papeisDaPosicao(j.pos)) {
    const r = perfilDaFuncao(j, j.pos, p), alvo = notaBruta(j.at, j.pos);
    assert.ok(Math.abs(notaBruta(r.at, j.pos) - alvo) <= 0.05 + 1e-9, "nota na posição igual");
    assert.ok(r.at.every((v, i) => Math.abs(v - j.at[i]) <= TETO_MAXIMO_DA_FUNCAO));
    if (r.chegou) assert.ok(r.nota >= alvo - 0.05 && r.nota <= alvo + 1.5, "rende a nota de hoje, sem bônus grande");
    if (notaNoPapel(j, j.pos, p) >= alvo - 0.05) assert.deepStrictEqual(r.at, j.at, "quem já rende não muda");
  }
}

let PGlite;
try { ({ PGlite } = await import("@electric-sql/pglite")); } catch { console.log("SQL: pulado (npm i --no-save @electric-sql/pglite@0.2.17)"); process.exit(0); }
const db = new PGlite(), q = async (s, p) => (await db.query(s, p)).rows;
await db.exec(`
create role anon; create role authenticated; create role service_role;
create table admins (x int); create function eh_admin() returns boolean language sql as $$ select exists (select 1 from admins) $$;
create schema if not exists auth; create function auth.uid() returns uuid language sql as $$ select '00000000-0000-0000-0000-000000000001'::uuid $$;
create table ligas (id bigint primary key, temporada int);
create table clubes (id bigint primary key, liga_id bigint, dono uuid);
create table jogadores (id bigint primary key, clube_id bigint, at smallint[], papel_jogado text);
insert into ligas values (1, 1); insert into clubes values (1, 1, '00000000-0000-0000-0000-000000000001'), (2, 1, null);
insert into jogadores values (10, 1, array_fill(25::smallint, array[25]), null), (20, 2, array_fill(25::smallint, array[25]), 'fixo');
`);
const sql = fs.readFileSync(new URL("../supabase/189_funcao_da_t1.sql", import.meta.url), "utf8");
await db.exec(sql); await db.exec(sql);
const sql190 = fs.readFileSync(new URL("../supabase/190_funcoes_sem_entrosamento.sql", import.meta.url), "utf8");
await db.exec(sql190); await db.exec(sql190);
await q(`select escolher_funcao(10, 'mezzala')`);
assert.equal((await q(`select funcao_t1 from jogadores where id = 10`))[0].funcao_t1, "mezzala");
await assert.rejects(q(`select escolher_funcao(20, 'mezzala')`), /não é do seu clube/);
await assert.rejects(q(`select escolher_funcao(10, 'x; drop')`), /Função desconhecida/);
await assert.rejects(q(`select aplicar_funcoes(1, '[]'::jsonb, true)`), /Só o administrador/);
await q(`insert into admins values (1)`);
const at = Array.from({ length: 25 }, (_, i) => 20 + i % 10);
assert.equal((await q(`select aplicar_funcoes(1, $1::jsonb, true) n`, [JSON.stringify([{ id: 20, at, papel: "box" }])]))[0].n, 1);
assert.deepStrictEqual((await q(`select at from jogadores where id = 20`))[0].at, at);
assert.equal((await q(`select papel_jogado from jogadores where id = 20`))[0].papel_jogado, null, "190: a troca não custa entrosamento");
await assert.rejects(q(`select escolher_funcao(10, 'box')`), /já fechou/);
await assert.rejects(q(`select aplicar_funcoes(1, '[]'::jsonb, false)`), /já foram aplicadas/);
console.log("189 função da T1: ok");
