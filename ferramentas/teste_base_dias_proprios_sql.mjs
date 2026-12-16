// Confere o supabase/198_base_em_dias_proprios.sql num Postgres em memória (PGlite): na próxima temporada, o jogo da base criado no dia de
// um jogo da liga vai para o dia seguinte (seg→ter, qua→qui) ou, se o seguinte estiver ocupado, para o anterior (dom→sáb, já que seg tem jogo);
// a temporada em andamento não muda; o arquivo roda duas vezes.
// Uso: node ferramentas/teste_base_dias_proprios_sql.mjs
import assert from "node:assert";
import fs from "node:fs";
let PGlite;
try { ({ PGlite } = await import("@electric-sql/pglite")); } catch { console.log("SQL: pulado (npm i --no-save @electric-sql/pglite@0.2.17)"); process.exit(0); }
const db = new PGlite(), q = async (s, p) => (await db.query(s, p)).rows;
await db.exec(`
create table ligas (id bigint primary key, temporada int, copa jsonb);
create table partidas (id bigserial primary key, liga_id bigint, inicio timestamptz);
create table base_jogos (id bigserial primary key, liga_id bigint, temporada int, inicio timestamptz);
insert into ligas values (1, 1, '{"datas": [{"inicio": "2027-01-08T11:00:00Z", "fim": "2027-01-08T13:00:00Z"}]}');
-- liga: dom 03/01, seg 04/01, qua 06/01 às 8h de Brasília (11h UTC); a copa reservou a sex 08/01
insert into partidas (liga_id, inicio) values (1, '2027-01-03T11:00:00Z'), (1, '2027-01-04T11:00:00Z'), (1, '2027-01-06T11:00:00Z');
`);
const sql = fs.readFileSync(new URL("../supabase/198_base_em_dias_proprios.sql", import.meta.url), "utf8");
await db.exec(sql);
await db.exec(sql); // idempotente: a temporada de partida não muda na segunda vez
assert.strictEqual((await q(`select base_dias_proprios_desde as d from ligas`))[0].d, 2);
const dia = async (temporada, inicio) => {
  const [r] = await q(`insert into base_jogos (liga_id, temporada, inicio) values (1, $1, $2) returning to_char(inicio at time zone 'America/Sao_Paulo', 'Dy DD/MM HH24:MI') as d`, [temporada, inicio]);
  return r.d;
};
assert.strictEqual(await dia(2, "2027-01-04T11:00:00Z"), "Tue 05/01 08:00", "seg → ter");
assert.strictEqual(await dia(2, "2027-01-06T11:00:00Z"), "Thu 07/01 08:00", "qua → qui");
assert.strictEqual(await dia(2, "2027-01-03T11:00:00Z"), "Sat 02/01 08:00", "dom → sáb (seg tem jogo)");
assert.strictEqual(await dia(2, "2027-01-07T11:00:00Z"), "Fri 08/01 08:00", "qui: sex é da copa e qua tem jogo: fica no dia seguinte");
assert.strictEqual(await dia(1, "2027-01-04T11:00:00Z"), "Mon 04/01 08:00", "temporada em andamento: não muda");
console.log("base em dias próprios (198): ok");
