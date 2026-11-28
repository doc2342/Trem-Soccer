// Confere o supabase/192_copinha_com_menos_de_32.sql num Postgres em memória (PGlite). Uso: node ferramentas/teste_copinha_menos_de_32_sql.mjs
import assert from "node:assert";
import fs from "node:fs";
let PGlite;
try { ({ PGlite } = await import("@electric-sql/pglite")); } catch { console.log("SQL: pulado (npm i --no-save @electric-sql/pglite@0.2.17)"); process.exit(0); }
const db = new PGlite(), q = async (s, p) => (await db.query(s, p)).rows;
const datas = JSON.stringify([1, 2, 3, 4, 5, 6].map(k => ({ inicio: `2099-01-0${k}`, fim: `2099-01-0${k}` })));
await db.exec(`
create role anon; create role authenticated; create role service_role;
create schema auth; create function auth.role() returns text language sql as $$ select 'service_role' $$;
create function public.eh_admin() returns boolean language sql as $$ select false $$;
create table ligas (id bigint primary key, temporada int, copa jsonb, fundo_taca int default 0);
create table clubes (id bigint primary key, liga_id bigint, pais text default 'Brasil', grupo text default 'A');
create table base_jogos (id serial primary key, liga_id bigint, temporada int, grupo text, rodada int, casa bigint, fora bigint, inicio timestamptz, fase text, copinha_fase int, chave int, processada boolean default false, vencedor bigint);
create table base_campeoes (liga_id bigint, temporada int, grupo text, clube_id bigint, primary key (liga_id, temporada, grupo));
create table financas (clube_id bigint, caixa int default 0);
create table lancamentos (clube_id bigint, temporada int, rodada int, tipo text, valor int, descricao text);
insert into clubes (id, liga_id) select g, 1 from generate_series(1, 28) g;
insert into clubes (id, liga_id, grupo) select g, 1, 'X' from generate_series(29, 40) g;   -- guardados: fora
insert into clubes (id, liga_id, pais, grupo) values (41, 1, 'Chile', 'CHI');               -- de fora: fora
`);
await db.query(`insert into ligas values (1, 1, $1::jsonb)`, [JSON.stringify({ datas: JSON.parse(datas) })]);
const sql = fs.readFileSync(new URL("../supabase/192_copinha_com_menos_de_32.sql", import.meta.url), "utf8");
await db.exec(sql); await db.exec(sql); // o fim do arquivo monta: a segunda vez não monta de novo
assert.equal((await q(`select count(*)::int n from base_jogos`))[0].n, 12, "28 clubes: 12 jogos na primeira fase");
assert.ok((await q(`select bool_and(copinha_fase = 2 and rodada = 102 and inicio = '2099-01-02') b from base_jogos`))[0].b, "na fase 2, na data dela");
const cop = (await q(`select copa from ligas`))[0].copa;
assert.equal(cop.copinha_entra, 3); assert.equal(cop.copinha_diretos.length, 4); assert.equal(cop.copinha_chave32.length, 16);
assert.ok(cop.copinha_diretos.every(id => id <= 28), "só clubes do Brasil fora dos guardados");
// primeira fase jogada (o mandante vence): as oitavas seguem as 16 vagas, com os diretos
await q(`update base_jogos set processada = true, vencedor = casa`);
await q(`select copinha_avancar(1)`);
const fase2 = Object.fromEntries((await q(`select chave, casa from base_jogos where copinha_fase = 2`)).map(p => [p.chave, Number(p.casa)]));
const oit = await q(`select casa, fora, chave, rodada from base_jogos where copinha_fase = 3 order by chave`), quem = v => v < 0 ? fase2[-v] : v;
assert.equal(oit.length, 8);
oit.forEach((p, i) => assert.deepStrictEqual([p.casa, p.fora].map(Number).sort(), [quem(cop.copinha_chave32[2 * i]), quem(cop.copinha_chave32[2 * i + 1])].sort(), "oitavas pela chave"));
assert.equal(oit[0].rodada, 103);
// as fases seguintes andam sem os diretos de novo
await q(`update base_jogos set processada = true, vencedor = casa where copinha_fase = 3`);
await q(`select copinha_avancar(1)`);
assert.equal((await q(`select count(*)::int n from base_jogos where copinha_fase = 4`))[0].n, 4, "quartas: 4 jogos");
console.log("192 copinha com menos de 32: ok");
