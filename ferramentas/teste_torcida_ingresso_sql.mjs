// Confere o supabase/184_torcida_e_ingresso.sql num Postgres em memória (PGlite). Uso: node ferramentas/teste_torcida_ingresso_sql.mjs
import assert from "node:assert";
import fs from "node:fs";
let PGlite;
try { ({ PGlite } = await import("@electric-sql/pglite")); } catch { console.log("SQL: pulado (npm i --no-save @electric-sql/pglite@0.2.17)"); process.exit(0); }
const db = new PGlite(), q = async (s, p) => (await db.query(s, p)).rows;
await db.exec(`
create role anon; create role authenticated; create role service_role;
create table admins (x int); create function eh_admin() returns boolean language sql as $$ select exists (select 1 from admins) $$;
create schema if not exists auth; create function auth.role() returns text language sql as $$ select 'service_role' $$;
create function auth.uid() returns uuid language sql as $$ select '00000000-0000-0000-0000-000000000001'::uuid $$;
create table ligas (id bigint primary key, temporada int);
create table clubes (id bigint primary key, liga_id bigint default 1, dono uuid, torcida int, humor numeric default 8, estadio_nivel int default 1,
  carne int default 0, carne_temporada int, torcida_fator numeric default 1, torcida_fator_temporada int);
create table partidas (id bigint primary key, liga_id bigint default 1, casa bigint, fora bigint, fase text default 'liga', grupo text, copa_fase int, rodada int default 1, sede text, publico int);
create table historico (liga_id bigint, temporada int, clube_id bigint, divisao int, grupo text, posicao int, destino text, copa text);
create function atracao_do_jogo(p bigint) returns numeric language sql as $$ select 1::numeric $$;
create function bonus_do_estadio(n int) returns numeric language sql as $$ select 1::numeric $$;
create function lugares_do_estadio(n int) returns int language sql as $$ select 5000 + 5000 * greatest(1, coalesce(n, 1)) $$;
create function lugares_da_sede(s text) returns int language sql as $$ select 80000 $$;
create function chave_da_final(f text, g text, c int) returns text language sql as $$ select 'COPA' $$;
insert into ligas values (1, 1);
insert into clubes (id, dono, torcida, estadio_nivel) values
  (1, '00000000-0000-0000-0000-000000000001', 15000, 1), -- procura 16 mil em 10 mil lugares: raiz de 1,6
  (2, null, 10000, 1), (3, null, 40000, 1), (4, null, 3000, 5), (5, null, 5000, 5);
insert into partidas (id, casa, fora) values (1, 1, 2), (2, 3, 2), (3, 4, 2), (4, 5, 2);
insert into partidas (id, casa, fora, fase, copa_fase) values (5, 1, 2, 'copa', 6);
insert into partidas (id, casa, fora, sede) values (6, 1, 2, 'maracana');
`);
const sql = fs.readFileSync(new URL("../supabase/184_torcida_e_ingresso.sql", import.meta.url), "utf8");
await db.exec(sql); await db.exec(sql); // duas vezes: idempotente
const preco = async id => +(await q(`select preco_do_jogo($1)::float p`, [id]))[0].p;
assert.ok(Math.abs(await preco(1) - Math.sqrt(1.6)) < 1e-9, "procura 1,6 → raiz");
assert.equal(+(await preco(2)).toFixed(4), 1.6, "teto de 160%");
assert.equal(+(await preco(3)).toFixed(4), 0.7, "piso de 70%");
assert.ok(Math.abs(await preco(5) - 2 * Math.sqrt(1.6)) < 1e-9, "final da copa: 2× por cima");
assert.equal(await preco(6), 1, "final em sede: sem mudança");
// ajuste do dono: só o dirigente, com limite de ±20%
assert.equal(+(await q(`select definir_ajuste_ingresso(1, 0.5)::float v`))[0].v, 0.2);
await assert.rejects(q(`select definir_ajuste_ingresso(2, 0.1)`), /Só o dirigente/);
assert.ok(Math.abs(await preco(1) - Math.sqrt(1.6) * 1.2) < 1e-9, "automático × 1,2");
// público com ingresso 20% acima: ÷ 1,2 (clube 5: 5 mil de torcida, 30 mil lugares, sem lotar)
await q(`update clubes set ajuste_ingresso = 0.2 where id = 5`);
const pub = +(await q(`select definir_publico(4) p`))[0].p;
assert.ok(pub >= Math.floor((4500 + 1000) / 1.2) && pub <= Math.ceil((5500 + 1000) / 1.2), "público ÷ 1,2: " + pub);
// prestígio: A de 12 (1º +0,10, 2º +0,05, último −0,03), guarda 80% do que havia acima de 1; B: quem sobe +0,03
await q(`insert into clubes (id, torcida, torcida_fator) select 100 + g, 1000, 1.5 from generate_series(1, 12) g`);
await q(`insert into clubes (id, torcida, torcida_fator) values (200, 1000, 1), (201, 1000, 1)`);
await q(`insert into historico select 1, 0, 100 + g, 1, 'A', g, 'ficou', case when g = 3 then 'campeão' end from generate_series(1, 12) g`);
await q(`insert into historico values (1, 0, 200, 2, 'B', 4, 'subiu', null), (1, 0, 201, 2, 'B', 8, 'ficou', null)`);
await q(`select atualizar_torcidas(1)`);
const f = Object.fromEntries((await q(`select id, torcida_fator::float f from clubes where id >= 100`)).map(r => [r.id, +r.f.toFixed(4)]));
assert.equal(f[101], 1.5); assert.equal(f[102], 1.45); assert.equal(f[112], 1.37); assert.equal(f[103], +(1.4 + 0.05 - 0.08 / 10 + 0.08).toFixed(4));
assert.equal(f[200], 1.03); assert.equal(f[201], 1, "último da B: no piso");
await q(`select atualizar_torcidas(1)`); // a segunda chamada na mesma temporada não soma de novo
assert.equal(+(await q(`select torcida_fator::float f from clubes where id = 101`))[0].f.toFixed(4), 1.5);
console.log("184 torcida e ingresso: ok");
