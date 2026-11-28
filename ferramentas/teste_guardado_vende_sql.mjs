// Confere o supabase/191_guardado_vende.sql num Postgres em memória (PGlite). Uso: node ferramentas/teste_guardado_vende_sql.mjs
import assert from "node:assert";
import fs from "node:fs";
let PGlite;
try { ({ PGlite } = await import("@electric-sql/pglite")); } catch { console.log("SQL: pulado (npm i --no-save @electric-sql/pglite@0.2.17)"); process.exit(0); }
const db = new PGlite(), q = async (s, p) => (await db.query(s, p)).rows;
await db.exec(`
create table clubes (id bigint primary key, grupo text);
create table ligas (id bigint primary key, vitrine bigint);
create table jogadores (id bigint primary key, clube_id bigint);
insert into clubes values (1, 'A'), (2, 'X'), (3, 'X'), (4, 'B'); -- 2 guardado, 3 vitrine
insert into ligas values (1, 3);
insert into jogadores values (10, 2), (11, 2), (12, 1), (13, 3), (14, 3);
create function guardado_congelado() returns trigger language plpgsql as $$ begin return new; end $$;
create trigger jogadores_guardado_congelado before update of clube_id on jogadores for each row execute function guardado_congelado();
`);
const sql = fs.readFileSync(new URL("../supabase/191_guardado_vende.sql", import.meta.url), "utf8");
await db.exec(sql); await db.exec(sql);
await q(`update jogadores set clube_id = 1 where id = 10`); // sai do guardado pela multa
assert.equal((await q(`select clube_id::int c from jogadores where id = 10`))[0].c, 1);
await assert.rejects(q(`update jogadores set clube_id = 2 where id = 12`), /não recebe/); // não entra no guardado
await assert.rejects(q(`update jogadores set clube_id = 1 where id = 13`), /não recebe/); // multa não pula o leilão da vitrine
await q(`select set_config('trem.vitrine', '1', false)`);
await q(`update jogadores set clube_id = 4 where id = 13`); // o leilão entrega
await q(`update jogadores set clube_id = 3 where id = 12`); // o agente manda para a vitrine
await assert.rejects(q(`update jogadores set clube_id = 2 where id = 14`), /não recebe/); // da vitrine para o guardado, nunca
console.log("191 guardado vende: ok");
