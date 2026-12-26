// Confere o supabase/199_peneira_desde_a_rodada_1.sql num Postgres em memória (PGlite) e a mesma regra no site (rodadaDaPeneira).
// Uso: node ferramentas/teste_peneira_rodada_1_sql.mjs
import assert from "node:assert";
import fs from "node:fs";
import { rodadaDaPeneira } from "../src/base.js";
assert.deepStrictEqual([0, 1, 2, 3].map(rodadaDaPeneira), [9, 9, 0, 0]);
let PGlite;
try { ({ PGlite } = await import("@electric-sql/pglite")); } catch { console.log("SQL: pulado (npm i --no-save @electric-sql/pglite@0.2.17)"); process.exit(0); }
const db = new PGlite(), q = async (s, p) => (await db.query(s, p)).rows;
await db.exec(`
create role anon; create role authenticated; create role service_role;
create table ligas (id bigint primary key, temporada int, feitas int);
create table clubes (id bigint primary key, liga_id bigint, dono uuid, peneira_temporada int);
create table jogadores (id bigserial primary key, clube_id bigint, nome text, nome_completo text, pais text, idade smallint, pos text, fam jsonb, at smallint[], principal boolean,
  salario int, salario_mercado int, contrato_ate int, protegido_ate int, juvenil boolean, formador bigint, escolinha boolean default false);
create table jogadores_ocultos (jogador_id bigint, tal smallint);
create function meu_clube_de(p_user uuid) returns bigint language sql as 'select id from clubes where dono = p_user';
create function rodadas_completas(p_liga bigint) returns int language sql as 'select feitas from ligas where id = p_liga';
insert into ligas values (1, 1, 8);
insert into clubes values (7, 1, '00000000-0000-0000-0000-000000000001', 0);
`);
const sql = fs.readFileSync(new URL("../supabase/199_peneira_desde_a_rodada_1.sql", import.meta.url), "utf8");
await db.exec(sql); await db.exec(sql); // idempotente
const jovem = [{ nome: "Zeca", idade: 16, pos: "MC", fam: { MC: "N" }, at: [10, 11], tal: 50, salario_mercado: 20 }];
const peneira = async () => (await q("select receber_jovens($1, $2) as r", ["00000000-0000-0000-0000-000000000001", JSON.stringify(jovem)]))[0].r;
await assert.rejects(peneira, /a partir da rodada 9/, "temporada 1, rodada 8: ainda travada");
await db.exec("update ligas set feitas = 9");
assert.strictEqual(await peneira(), "A peneira revelou 1 juvenil.");
await db.exec("update ligas set temporada = 2, feitas = 0");
assert.strictEqual(await peneira(), "A peneira revelou 1 juvenil.", "temporada 2: liberada antes da primeira rodada");
await assert.rejects(peneira, /já foi feita/, "continua uma por temporada");
assert.strictEqual((await q("select count(*)::int as n from jogadores"))[0].n, 2);
console.log("peneira desde a rodada 1: ok");
