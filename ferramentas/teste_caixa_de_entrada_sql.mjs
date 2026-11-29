// Confere o supabase/194_caixa_de_entrada.sql num Postgres em memória (PGlite). Uso: node ferramentas/teste_caixa_de_entrada_sql.mjs
import assert from "node:assert";
import fs from "node:fs";
let PGlite;
try { ({ PGlite } = await import("@electric-sql/pglite")); } catch { console.log("SQL: pulado (npm i --no-save @electric-sql/pglite@0.2.17)"); process.exit(0); }
const db = new PGlite(), q = async (s, p) => (await db.query(s, p)).rows;
const A = "00000000-0000-0000-0000-00000000000a", B = "00000000-0000-0000-0000-00000000000b";
await db.exec(`
do $$ begin create role anon; exception when others then null; end $$;
do $$ begin create role authenticated; exception when others then null; end $$;
do $$ begin create role service_role; exception when others then null; end $$;
create schema if not exists auth;
create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('teste.uid', true), '')::uuid $$;
create function eh_admin() returns boolean language sql as $$ select current_setting('teste.admin', true) = '1' $$;
create table clubes (id bigint primary key, liga_id bigint, dono uuid, nome text);
create function meu_clube() returns bigint language sql as $$ select id from clubes where dono = auth.uid() order by id limit 1 $$;
create table jogadores (id bigint primary key, clube_id bigint, nome text, pos text, at smallint[], treino_pts smallint[], fam jsonb, aprende jsonb);
create table jogadores_ocultos (jogador_id bigint primary key, no_teto boolean);
create table ligas (id bigint primary key, temporada int);
insert into ligas values (1, 2), (2, 2);
create table revelados (id serial, liga_id bigint default 1, clube_id bigint, temporada int, origem text, jogador_id bigint, nome text, pos text, idade int, at smallint[]);
create table transferencias (id serial, temporada int, tipo text, jogador_id bigint, jogador text, pos text, de_clube bigint, para_clube bigint, valor int);
create table propostas (id serial primary key, jogador_id bigint, comprador bigint, vendedor bigint, valor int, salario int, temporadas int, contra_valor int, estado text default 'pendente', motivo text);
create table lancamentos (id serial, clube_id bigint, temporada int, rodada int, tipo text, valor int, descricao text);
insert into clubes values (1, 1, '${A}', 'Trem'), (2, 1, '${B}', 'Aurora'), (3, 1, null, 'Bot'), (4, 2, '00000000-0000-0000-0000-00000000000c', 'Outra liga');
`);
const sql = fs.readFileSync(new URL("../supabase/194_caixa_de_entrada.sql", import.meta.url), "utf8");
await db.exec(sql); await db.exec(sql);
const msgs = async c => q(`select tipo, assunto, dados, corpo, lida from mensagens where clube_id = $1 order by id`, [c]);
const at = v => `{${Array(22).fill(v).join(",")}}`;

// base: dois jovens na virada viram uma mensagem só; o bot não recebe
await q(`insert into revelados (clube_id, temporada, origem, jogador_id, nome, pos, idade, at) values
  (1, 2, 'virada', 10, 'Fulano', 'MEI', 16, '${at(5)}'), (1, 2, 'virada', 11, 'Ciclano', 'ZAG', 17, '${at(6)}'), (1, 2, 'peneira', 12, 'Beltrano', 'ATA', 15, null), (3, 2, 'virada', 13, 'X', 'GOL', 16, null)`);
let m = await msgs(1);
assert.equal(m.length, 2, "virada e peneira em mensagens separadas");
assert.match(m[0].assunto, /subiram na virada \(T2\)/);
assert.deepStrictEqual(m[0].dados.itens.map(i => i.nome), ["Fulano", "Ciclano"]);
assert.equal(m[1].dados.itens.length, 1);
assert.equal((await msgs(3)).length, 0, "clube do bot não recebe");

// transferência: chegou para um, saiu para o outro
await q(`insert into transferencias (temporada, tipo, jogador_id, jogador, pos, de_clube, para_clube, valor) values (2, 'negociada', 20, 'Craque', 'ATA', 2, 1, 500)`);
assert.match((await msgs(1)).at(-1).assunto, /^Contratação: Craque/);
assert.equal((await msgs(2)).at(-1).dados.lado, "saiu");

// proposta: nova vai ao vendedor, contra ao comprador, mudança para o mesmo estado não repete
await q(`insert into jogadores values (30, 2, 'Alvo', 'MEI', '${at(5)}', '${at(0)}', null, null)`);
await q(`insert into propostas (jogador_id, comprador, vendedor, valor, salario, temporadas) values (30, 1, 2, 100, 10, 2)`);
assert.match((await msgs(2)).at(-1).assunto, /^Proposta por Alvo/);
await q(`update propostas set estado = 'contra', contra_valor = 150`);
await q(`update propostas set contra_valor = 160`);
assert.equal((await msgs(1)).filter(x => x.tipo === "proposta").length, 1);

// finanças: lançamentos da mesma rodada juntam
await q(`insert into lancamentos (clube_id, temporada, rodada, tipo, valor) values (1, 2, 5, 'tv', 100), (1, 2, 5, 'salarios', -80), (1, 2, 5, 'nada', 0)`);
m = (await msgs(1)).filter(x => x.tipo === "financas");
assert.equal(m.length, 1); assert.equal(m[0].dados.itens.length, 2, "lançamento zero fica de fora");

// treino: só quem mudou entra; o treino continua gravando
await q(`insert into jogadores values (40, 1, 'Treinado', 'LAT', '${at(5)}', '${at(0)}', null, null), (41, 1, 'Parado', 'VOL', '${at(5)}', '${at(0)}', null, null)`);
const lista = [{ id: 40, at: Array(22).fill(6), pts: Array(22).fill(0) }, { id: 41, at: Array(22).fill(5), pts: Array(22).fill(0) }];
assert.equal((await q(`select aplicar_treino($1) n`, [JSON.stringify(lista)]))[0].n, 2);
m = (await msgs(1)).filter(x => x.tipo === "treino");
assert.equal(m.length, 1); assert.deepStrictEqual(m[0].dados.itens.map(i => i.nome), ["Treinado"]);
assert.equal((await q(`select at[1] a from jogadores where id = 40`))[0].a, 6);

// dirigente: envia, a outra ponta lê, limites e regras
await q(`select set_config('teste.uid', '${A}', false)`);
const id = (await q(`select enviar_mensagem(2, 'Amistoso?', 'Bora jogar') id`))[0].id;
await assert.rejects(q(`select enviar_mensagem(3, 'oi', 'oi')`), /não tem dirigente/);
await assert.rejects(q(`select enviar_mensagem(4, 'oi', 'oi')`), /outra liga/);
await assert.rejects(q(`select enviar_mensagem(2, '', 'oi')`), /assunto/);
await assert.rejects(q(`select enviar_mensagem(2, 'oi', $1)`, ["x".repeat(2001)]), /muito longa/);
await q(`select set_config('teste.uid', '${B}', false)`);
assert.equal((await q(`select marcar_mensagens_lidas(array[$1::bigint]) n`, [id]))[0].n, 1);
await q(`select set_config('teste.uid', '${A}', false)`);
assert.equal((await q(`select marcar_mensagens_lidas(array[$1::bigint]) n`, [id]))[0].n, 0, "remetente não marca a do outro como lida");
// apagar: o destinatário apaga, o remetente ainda vê; quando os dois apagam, some
await q(`select set_config('teste.uid', '${B}', false)`); await q(`select apagar_mensagens(array[$1::bigint])`, [id]);
assert.equal((await q(`select count(*)::int n from mensagens where id = $1`, [id]))[0].n, 1);
await q(`select set_config('teste.uid', '${A}', false)`); await q(`select apagar_mensagens(array[$1::bigint])`, [id]);
assert.equal((await q(`select count(*)::int n from mensagens where id = $1`, [id]))[0].n, 0);

// novidades: tabela existe e aceita título e texto
await q(`insert into novidades (titulo, corpo) values ('Caixa de entrada', 'Chegou!')`);
assert.equal((await q(`select count(*)::int n from novidades`))[0].n, 1);
console.log("194 caixa de entrada: ok");

// 195: juvenis que chegaram antes do 194 (sem mensagem) ganham a mensagem da temporada atual; rodar de novo não duplica
await q(`alter table revelados disable trigger mensagem_da_base`);
await q(`insert into revelados (clube_id, temporada, origem, jogador_id, nome, pos, idade) values
  (2, 2, 'virada', 50, 'Antigo1', 'DC', 16), (2, 2, 'virada', 51, 'Antigo2', 'ST', 17), (2, 1, 'virada', 52, 'DaTemporadaPassada', 'GK', 16)`);
const sql195 = fs.readFileSync(new URL("../supabase/195_mensagens_dos_juvenis_da_temporada.sql", import.meta.url), "utf8");
await db.exec(sql195); await db.exec(sql195);
m = (await msgs(2)).filter(x => x.tipo === "base");
assert.equal(m.length, 1, "uma mensagem, sem duplicar");
assert.deepStrictEqual(m[0].dados.itens.map(i => i.nome), ["Antigo1", "Antigo2"], "só a temporada atual");
assert.equal((await msgs(1)).filter(x => x.tipo === "base").length, 2, "quem já tinha a mensagem fica como está");
console.log("195 mensagens dos juvenis: ok");
