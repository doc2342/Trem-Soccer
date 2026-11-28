// Confere o supabase/188_loja.sql num Postgres em memória (PGlite). Uso: node ferramentas/teste_loja_sql.mjs
import assert from "node:assert";
import fs from "node:fs";
let PGlite;
try { ({ PGlite } = await import("@electric-sql/pglite")); } catch { console.log("SQL: pulado (npm i --no-save @electric-sql/pglite@0.2.17)"); process.exit(0); }
const db = new PGlite(), q = async (s, p) => (await db.query(s, p)).rows;
await db.exec(`
create role anon; create role authenticated; create role service_role;
create function eh_admin() returns boolean language sql as $$ select true $$;
create schema if not exists auth; create function auth.role() returns text language sql as $$ select 'service_role' $$;
create table ligas (id bigint primary key, temporada int);
create table clubes (id bigint primary key, liga_id bigint default 1, torcida int, humor numeric default 8, torcida_fator numeric default 1,
  ct_nivel int default 0, medico_nivel int default 0, fisio_nivel int default 0, base_nivel int default 0, estadio_nivel int default 1, estadio_visual jsonb);
create table financas (clube_id bigint primary key, caixa int);
create table lancamentos (clube_id bigint, temporada int, rodada int, tipo text, valor int, descricao text);
create table partidas (id bigint primary key, liga_id bigint default 1, casa bigint, fora bigint, fase text, rodada int, financeiro boolean default false);
create table obras (id serial primary key, clube_id bigint, estrutura text, nivel_alvo int, custo int, rodadas_total int, rodadas_restantes int, concluida boolean default false, termina_em timestamptz);
create function meu_clube() returns bigint language sql as $$ select 1::bigint $$;
create function custo_da_obra(e text, n int) returns int language sql as $$ select (array[250, 500, 1000, 2000, 4000])[n] $$;
create function prazo_da_obra(n int) returns int language sql as $$ select (array[2, 5, 10, 17, 26])[n] $$;
create function troca_do_estadio(c bigint, m text, ci text) returns jsonb language sql as $$ select '{}'::jsonb $$;
create function horas_do_dia(l bigint) returns numeric language sql as $$ select 24::numeric $$;
create function manutencao_extra_do_estadio(n int) returns int language sql as $$ select 0 $$;
insert into ligas values (1, 1);
insert into clubes (id, torcida) values (1, 14000), (2, 20000);
insert into financas values (1, 5000), (2, 5000);
insert into partidas (id, casa, fora, fase, rodada) values (1, 1, 2, 'liga', 1), (2, 1, 2, 'copa', 101);
`);
const sql = fs.readFileSync(new URL("../supabase/188_loja.sql", import.meta.url), "utf8");
await db.exec(sql); await db.exec(sql);
// obra: começa, paga, e ao vencer o prazo sobe o nível
await q(`select iniciar_obra('loja')`);
assert.equal((await q(`select caixa from financas where clube_id = 1`))[0].caixa, 4750);
await q(`update obras set termina_em = now() - interval '1 minute'`);
await q(`select concluir_obras()`);
assert.equal((await q(`select loja_nivel from clubes where id = 1`))[0].loja_nivel, 1);
// vende na rodada de liga (gatilho do financeiro), não na copa; só quem tem loja
await q(`update partidas set financeiro = true where id in (1, 2)`);
const lanc = await q(`select clube_id::int c, valor from lancamentos where tipo = 'loja'`);
assert.deepStrictEqual(lanc, [{ c: 1, valor: Math.round(14000 * (0.85 + 0.3 * 8 / 16) * 1.0 / 1000) }]); // 14 mil
await q(`update partidas set financeiro = true where id = 1`); // de novo: não vende duas vezes
assert.equal((await q(`select count(*)::int n from lancamentos where tipo = 'loja'`))[0].n, 1);
// manutenção: 5% do custo acumulado (nível 1: 250 → 13)
assert.equal((await q(`select manutencao_por_temporada(1) m`))[0].m, 13); // estádio nível 1 não paga (custo acumulado 0, do 117)
console.log("188 loja: ok");
