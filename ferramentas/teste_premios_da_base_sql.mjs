// Confere o supabase/187_premios_da_base.sql num Postgres em memória (PGlite). Uso: node ferramentas/teste_premios_da_base_sql.mjs
import assert from "node:assert";
import fs from "node:fs";
let PGlite;
try { ({ PGlite } = await import("@electric-sql/pglite")); } catch { console.log("SQL: pulado (npm i --no-save @electric-sql/pglite@0.2.17)"); process.exit(0); }
const db = new PGlite(), q = async (s, p) => (await db.query(s, p)).rows;
await db.exec(`
create function eh_admin() returns boolean language sql as $$ select true $$;
create schema if not exists auth; create function auth.role() returns text language sql as $$ select 'service_role' $$;
create table ligas (id bigint primary key, temporada int, fundo_taca int);
create table financas (clube_id bigint primary key, caixa int default 0);
create table lancamentos (clube_id bigint, temporada int, rodada int, tipo text, valor int, descricao text);
create table base_campeoes (liga_id bigint, temporada int, grupo text, clube_id bigint, primary key (liga_id, temporada, grupo));
create table premios_individuais (liga_id bigint, temporada int, comp text, premio text, jogador_id text, jogador text, pos text, clube_id bigint, valor int, numero numeric, primary key (liga_id, temporada, comp, premio));
create table base_jogos (id serial primary key, liga_id bigint, temporada int, grupo text, rodada int, casa bigint, fora bigint, processada boolean, gols_casa int, gols_fora int, fase text, dados jsonb);
insert into ligas values (1, 1, 10000); insert into financas values (1), (2);
`);
const jog = (id, t, g, a, nota, min = 90) => ({ id, n: "J" + id, t, p: "SC", g, a, nota, min });
// 2 rodadas: o clube 1 vence as duas; j1 (clube 1) faz 3 gols; j2 (clube 2) dá 2 assistências; j3 jogou só 1 de 2 (metade: vale) com nota 9
await q(`insert into base_jogos (liga_id, temporada, grupo, rodada, casa, fora, processada, gols_casa, gols_fora, dados) values
  (1, 1, 'B', 1, 1, 2, true, 2, 0, $1), (1, 1, 'B', 2, 2, 1, true, 1, 2, $2)`, [
  JSON.stringify({ jogadores: [jog("j1", 0, 2, 0, 8), jog("j2", 1, 0, 1, 6), jog("j3", 1, 0, 0, 9)] }),
  JSON.stringify({ jogadores: [jog("j1", 1, 1, 0, 7), jog("j2", 0, 1, 1, 6.5), jog("j3", 0, 0, 0, null, 0)] })]);
const sql = fs.readFileSync(new URL("../supabase/187_premios_da_base.sql", import.meta.url), "utf8");
await db.exec(sql); await db.exec(sql);
const txt = (await q(`select premiar_liga_de_base(1) t`))[0].t;
assert.match(txt, /150 mil em 3 prêmios individuais da base/);
const p = Object.fromEntries((await q(`select premio, jogador_id, clube_id::int c, numero::float n from premios_individuais`)).map(r => [r.premio, r]));
assert.equal(p.base_artilheiro.jogador_id, "j1"); assert.equal(p.base_artilheiro.c, 1); assert.equal(p.base_artilheiro.n, 3);
assert.equal(p.base_garcom.jogador_id, "j2"); assert.equal(p.base_garcom.c, 2);
assert.equal(p.base_melhor.jogador_id, "j3", "nota 9 em metade das rodadas vale");
const caixa = Object.fromEntries((await q(`select clube_id::int c, caixa from financas`)).map(r => [r.c, r.caixa]));
assert.deepStrictEqual(caixa, { 1: 250, 2: 100 }); // clube 1: título 200 + artilheiro 50; clube 2: garçom e melhor
assert.equal((await q(`select fundo_taca from ligas`))[0].fundo_taca, 10000 - 350);
assert.equal((await q(`select premiar_liga_de_base(1) t`))[0].t, "", "segunda chamada não paga de novo");
console.log("187 prêmios da base: ok");
