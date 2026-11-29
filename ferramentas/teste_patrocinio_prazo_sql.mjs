// Confere o supabase/196_patrocinio_ate_7_dias_e_remendos.sql num Postgres em memória (PGlite). Uso: node ferramentas/teste_patrocinio_prazo_sql.mjs
// lancar_rodada e definir_publico entram com o texto exato do 167 e do 184 (os que apagaram os remendos); o 196 tem que devolvê-los.
import assert from "node:assert";
import fs from "node:fs";
let PGlite;
try { ({ PGlite } = await import("@electric-sql/pglite")); } catch { console.log("SQL: pulado (npm i --no-save @electric-sql/pglite@0.2.17)"); process.exit(0); }
const db = new PGlite(), q = async (s, p) => (await db.query(s, p)).rows;
const ler = f => fs.readFileSync(new URL("../supabase/" + f, import.meta.url), "utf8");
const funcao = (texto, nome) => texto.match(new RegExp(`create or replace function public\\.${nome}\\([\\s\\S]*?\\nend \\$\\$;`))[0];
const A = "00000000-0000-0000-0000-00000000000a";
await db.exec(`
do $$ begin create role anon; exception when others then null; end $$;
do $$ begin create role authenticated; exception when others then null; end $$;
do $$ begin create role service_role; exception when others then null; end $$;
create schema if not exists auth;
create function auth.uid() returns uuid language sql as $$ select '${A}'::uuid $$;
create function auth.role() returns text language sql as $$ select 'service_role' $$;
create function eh_admin() returns boolean language sql as $$ select true $$;
create table ligas (id bigint primary key, temporada int, rodadas_por_temporada int, receita_tv int, receita_patrocinio int, preco_ingresso int, torcida_base int, fundo_taca int);
create table clubes (id bigint primary key, liga_id bigint, grupo text, dono uuid, divisao int, nome text, torcida int, humor numeric, estadio_nivel int, carne int, carne_temporada int, socios_auto boolean, ajuste_ingresso numeric, torcida_fator numeric);
create table divisoes (liga_id bigint, divisao int, receita_tv int, receita_patrocinio int, preco_ingresso int, torcida_base int);
create table partidas (id bigint primary key, liga_id bigint, grupo text, fase text, rodada int, casa bigint, fora bigint, inicio timestamptz, sede text, publico int, financeiro boolean, copa_fase int);
create table resultados (partida_id bigint primary key, gols_casa int, gols_fora int, vencedor bigint, penaltis jsonb);
create table metas (liga_id bigint, temporada int, clube_id bigint, grupo text, faixa_min int, faixa_max int, primary key (liga_id, temporada, clube_id));
create table lancamentos (id serial, clube_id bigint, temporada int, rodada int, tipo text, valor int, descricao text);
create table financas (clube_id bigint primary key, caixa int);
create function meu_clube() returns bigint language sql as $$ select 1::bigint $$;
create function rodadas_do_grupo(p_liga bigint, p_grupo text) returns int language sql as $$ select 14 $$;
insert into ligas values (1, 1, 22, 0, 5600, 0, 0, 0);
insert into clubes (id, liga_id, grupo, dono, divisao, nome) values (1, 1, 'B1', '${A}', 2, 'Trem'), (2, 1, 'B1', '00000000-0000-0000-0000-00000000000b', 2, 'Aurora');
insert into financas values (1, 1000), (2, 1000);
`);
// 115 sem o remendo do fim (ele mexeria no lancar_rodada antes do teste); depois o lancar_rodada do 167 e o definir_publico do 184
await db.exec(ler("115_patrocinio.sql").split("-- lancar_rodada e zerar_confianca ganham")[0]);
await db.exec(funcao(ler("167_obras_em_dias.sql"), "lancar_rodada"));
await db.exec(funcao(ler("184_torcida_e_ingresso.sql"), "definir_publico"));
const def = async f => (await q(`select pg_get_functiondef('public.${f}'::regprocedure) d`))[0].d;
assert.ok(!(await def("lancar_rodada(bigint)")).includes("patrocinio_semanal"), "o 167 não tem o patrocínio (o defeito)");

const sql = ler("196_patrocinio_ate_7_dias_e_remendos.sql");
await db.exec(sql); await db.exec(sql);
const lr = await def("lancar_rodada(bigint)");
for (const t of ["patrocinio_semanal", "rotulo_patrocinio", "rodadas_do_grupo", "custo_de_operacao", "garantir_socios", "pagar_socios", "v_rec numeric", "round(v_tv * v_rec)::int"]) assert.ok(lr.includes(t), "lancar_rodada sem " + t);
assert.ok(!lr.includes("v_l.rodadas_por_temporada"), "toda divisão passa a ser pelas rodadas do grupo");
assert.equal(lr.split("patrocinio_semanal").length - 1, 1, "rodar duas vezes não duplica");
assert.ok((await def("definir_publico(bigint)")).includes("garantir_socios"));

// prazo: 1ª rodada começou ontem → aberto por mais 6 dias
await q(`insert into partidas (id, liga_id, grupo, fase, rodada, inicio) values (1, 1, 'B1', 'liga', 1, now() - interval '1 day'), (2, 1, 'B1', 'liga', 2, now() + interval '1 day')`);
let p = (await q(`select propostas_patrocinio() p`))[0].p;
assert.equal(p.aberto, true); assert.ok(p.prazo);

// clube 1 já com contrato fechado (segura, luvas 3000) e uma rodada paga com o valor fixo (400): troca para a agressiva
await q(`insert into metas values (1, 1, 1, 'B1', 3, 5)`);
await q(`alter table metas add column distribuicao jsonb`).catch(() => {});
await q(`update metas set distribuicao = '[0.1,0.2,0.3,0.2,0.1,0.05,0.05]'`);
await q(`insert into patrocinios (liga_id, temporada, clube_id, marca, proposta, fidelidade, base, luvas, bonus, meta, chance, travado) values (1, 1, 1, 'gazeta_dugoutense', 'segura', 0, 4000, 3000, 1000, 4, 0.8, true)`);
await q(`insert into lancamentos (clube_id, temporada, rodada, tipo, valor, descricao) values (1, 1, 1, 'patrocinio', 400, 'Patrocínio')`);
const msg = (await q(`select escolher_patrocinio('podcast_10min', 'agressiva') m`))[0].m;
assert.match(msg, /Dá para trocar até/);
const r = (await q(`select * from patrocinios where clube_id = 1 and temporada = 1`))[0];
assert.equal(r.proposta, "agressiva"); assert.equal(r.travado, true); assert.ok(r.meta && r.bonus, "meta e bônus recalculados na hora");
const esperado = Math.round(r.luvas * 1 / 14) - 400;
const ac = await q(`select valor from lancamentos where clube_id = 1 and descricao like 'Acerto das luvas%'`);
assert.equal(ac.length, 1); assert.equal(ac[0].valor, esperado, "acerto: luvas novas × rodadas pagas ÷ rodadas do grupo − o que já entrou");
assert.equal((await q(`select caixa from financas where clube_id = 1`))[0].caixa, 1000 + esperado);
// trocar de novo não acerta duas vezes: o acerto anterior entra na conta
await q(`select escolher_patrocinio('podcast_10min', 'agressiva')`);
assert.equal((await q(`select coalesce(sum(valor), 0)::int s from lancamentos where clube_id = 1 and tipo = 'patrocinio'`))[0].s, Math.round(r.luvas / 14));

// clube 2: sem contrato, uma rodada paga com o valor fixo; na próxima rodada o contrato fecha e a parcela acerta a diferença
await q(`insert into lancamentos (clube_id, temporada, rodada, tipo, valor, descricao) values (2, 1, 1, 'patrocinio', 400, 'Patrocínio')`);
const parcela = (await q(`select patrocinio_semanal(2, 1, 14) v`))[0].v;
const c2 = (await q(`select luvas, travado from patrocinios where clube_id = 2`))[0];
assert.equal(c2.travado, true);
assert.equal(parcela, Math.round(c2.luvas / 14) + Math.round(c2.luvas / 14) - 400);
assert.equal((await q(`select patrocinio_semanal(2, 1, 14) v`))[0].v, Math.round(c2.luvas / 14), "depois de fechado, parcela normal");

// passou o prazo: recusa
await q(`update partidas set inicio = now() - interval '8 days' where id = 1`);
await assert.rejects(q(`select escolher_patrocinio('podcast_10min', 'segura')`), /prazo do patrocínio acabou/);
assert.equal((await q(`select propostas_patrocinio() p`))[0].p.aberto, false);
console.log("196 patrocínio até 7 dias e remendos: ok");
