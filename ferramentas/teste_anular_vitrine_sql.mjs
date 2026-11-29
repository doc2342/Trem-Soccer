// Confere o supabase/197_anular_com_a_vitrine.sql num Postgres em memória (PGlite). Uso: node ferramentas/teste_anular_vitrine_sql.mjs
import assert from "node:assert";
import fs from "node:fs";
let PGlite;
try { ({ PGlite } = await import("@electric-sql/pglite")); } catch { console.log("SQL: pulado (npm i --no-save @electric-sql/pglite@0.2.17)"); process.exit(0); }
const db = new PGlite(), q = async (s, p) => (await db.query(s, p)).rows;
const ler = f => fs.readFileSync(new URL("../supabase/" + f, import.meta.url), "utf8");
const funcao = (texto, nome) => texto.match(new RegExp(`create or replace function public\\.${nome}\\([\\s\\S]*?\\nend \\$\\$;`))[0];
await db.exec(`
do $$ begin create role anon; exception when others then null; end $$;
do $$ begin create role authenticated; exception when others then null; end $$;
create function eh_admin() returns boolean language sql as $$ select true $$;
create table ligas (id bigint primary key, temporada int, vitrine bigint, fundo_taca int, pausada boolean);
create table clubes (id bigint primary key, liga_id bigint, grupo text, dono uuid, nome text);
create table jogadores (id bigint primary key, clube_id bigint, nome text, pos text, idade int, salario int, salario_mercado int, contrato_ate int, protegido boolean, protegido_ate int,
  chegou_temporada int, chegou_janela text, vitrine_minimo int, vitrine_dono uuid, livre_ate timestamptz, livre_inicio timestamptz, a_venda boolean, preco_pedido int,
  listado_em timestamptz, bots_viram text, juvenil boolean, emprestado_de bigint, principal boolean, treino jsonb);
create table transferencias (id serial primary key, liga_id bigint, temporada int, janela text, tipo text, jogador_id bigint, jogador text, pos text, de_clube bigint, para_clube bigint,
  valor int, taxa int not null default 0, taxa_distribuida boolean not null default false, salario_antes int, contrato_antes int, protegido_ate_antes int);
create table financas (clube_id bigint primary key, caixa int);
create table lancamentos (id serial, clube_id bigint, temporada int, rodada int, tipo text, valor int, descricao text);
create table propostas (id serial, jogador_id bigint, comprador bigint, vendedor bigint, estado text, motivo text, atualizada_em timestamptz);
create table ofertas_livres (id serial, jogador_id bigint, clube_id bigint, valor int);
insert into ligas values (1, 1, 91, 100000, false);
insert into clubes values (31, 1, 'B1', '00000000-0000-0000-0000-00000000000a', 'Lua'), (91, 1, 'X', null, 'Vitrine do agente');
insert into financas values (31, 5000);
`);
await db.exec(funcao(ler("152_vitrine.sql"), "guardado_congelado"));
await db.exec(`create trigger guardado before update on jogadores for each row execute function guardado_congelado()`);
await db.exec(funcao(ler("171_vitrine_compra_listados.sql"), "vitrine_compra_listados"));

// o defeito: sem a chave trem.vitrine a trava barra a volta
await q(`insert into jogadores (id, clube_id) values (99, 91)`);
await assert.rejects(q(`update jogadores set clube_id = 31 where id = 99`), /Clube guardado/);
await q(`delete from jogadores`);

const sql = ler("197_anular_com_a_vitrine.sql");
await db.exec(sql); await db.exec(sql);
const conf = (await db.exec(sql)).at(-1).rows[0];
assert.deepStrictEqual(conf, { anular_ok: true, piso_ok: true });

// venda à vitrine por 1 (preço errado) anulada: volta ao Lua, o Lua devolve, o fundo recebe, lances caem
await q(`insert into jogadores (id, clube_id, nome, pos, salario, salario_mercado, vitrine_minimo, vitrine_dono) values (1, 91, 'Enoque', 'ZAG', 310, 310, 930, '00000000-0000-0000-0000-00000000000a')`);
await q(`insert into transferencias (liga_id, temporada, tipo, jogador_id, jogador, de_clube, para_clube, valor) values (1, 1, 'vitrine_lista', 1, 'Enoque', 31, 91, 1)`);
await q(`insert into ofertas_livres (jogador_id, clube_id, valor) values (1, 50, 930)`);
await q(`update ligas set fundo_taca = fundo_taca - 1`);
assert.match((await q(`select anular_transferencia(1) m`))[0].m, /anulada/);
const j = (await q(`select clube_id, vitrine_minimo, vitrine_dono from jogadores where id = 1`))[0];
assert.deepStrictEqual(j, { clube_id: 31, vitrine_minimo: null, vitrine_dono: null });
assert.equal((await q(`select caixa from financas where clube_id = 31`))[0].caixa, 4999);
assert.equal((await q(`select fundo_taca from ligas`))[0].fundo_taca, 100000);
assert.equal((await q(`select count(*)::int n from ofertas_livres`))[0].n, 0);
assert.equal((await q(`select count(*)::int n from transferencias`))[0].n, 0);
assert.equal((await q(`select count(*)::int n from lancamentos where clube_id = 91`))[0].n, 0, "a vitrine não ganha lançamento");

// compra na vitrine anulada: volta ao leilão com o mínimo pago, o comprador recebe de volta, o fundo devolve
await q(`insert into transferencias (liga_id, temporada, tipo, jogador_id, jogador, de_clube, para_clube, valor) values (1, 1, 'vitrine', 1, 'Enoque', 91, 31, 2000)`);
await q(`select anular_transferencia(2)`);
assert.deepStrictEqual((await q(`select clube_id, vitrine_minimo from jogadores where id = 1`))[0], { clube_id: 91, vitrine_minimo: 2000 });
assert.equal((await q(`select caixa from financas where clube_id = 31`))[0].caixa, 6999);
assert.equal((await q(`select fundo_taca from ligas`))[0].fundo_taca, 98000);

// o piso entrou no filtro da compra pela lista
assert.match((await q(`select pg_get_functiondef('public.vitrine_compra_listados(bigint)'::regprocedure) d`))[0].d, /j\.preco_pedido >= coalesce\(j\.salario_mercado, j\.salario\)/);
console.log("197 anular com a vitrine: ok");
