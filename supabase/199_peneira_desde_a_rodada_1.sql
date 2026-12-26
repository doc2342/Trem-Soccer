-- Trem Soccer · 199: a peneira libera desde o começo da temporada (dono, 26/12, pedido do bnetto).
-- Da temporada 2 em diante o dirigente faz a peneira quando quiser, a partir da rodada 1; continua uma por temporada.
-- Na temporada 1 (em andamento) nada muda: libera depois da rodada 9.
-- Como usar: no painel do Supabase, abrir SQL Editor, colar este arquivo inteiro e clicar em Run. Pode ser executado mais de uma vez.
-- Precisa do 155_garotos_da_escolinha.sql já executado. Não precisa republicar função; o site já acompanha.

-- receber_jovens: igual à do 155, só com a trava da rodada 9 valendo até a temporada 1
create or replace function public.receber_jovens(p_user uuid, p_lista jsonb) returns text
language plpgsql security definer set search_path = public as $$
declare v_c clubes%rowtype; v_l ligas%rowtype; r record; v_id bigint; n int := 0; v_saiu int := 0;
begin
  select * into v_c from clubes where id = public.meu_clube_de(p_user) for update;
  if v_c.id is null then raise exception 'Você não tem clube.'; end if;
  select * into v_l from ligas where id = v_c.liga_id;
  if v_l.temporada < 2 and rodadas_completas(v_l.id) < 9 then raise exception 'A peneira só acontece a partir da rodada 9.'; end if;
  if v_c.peneira_temporada is not distinct from v_l.temporada then raise exception 'A peneira desta temporada já foi feita.'; end if;
  update clubes set peneira_temporada = v_l.temporada where id = v_c.id;
  for r in select value as v from jsonb_array_elements(coalesce(p_lista, '[]'::jsonb)) loop
    if (select count(*) from jogadores where clube_id = v_c.id and juvenil) >= 25 then
      delete from jogadores where id = (select id from jogadores where clube_id = v_c.id and escolinha order by (select sum(x) from unnest(at) x), id limit 1);
      if found then v_saiu := v_saiu + 1; end if;
    end if;
    exit when (select count(*) from jogadores where clube_id = v_c.id and juvenil) >= 25; -- sem vaga entre os juvenis: os que não couberem ficam de fora
    insert into jogadores (clube_id, nome, nome_completo, pais, idade, pos, fam, at, principal, salario, salario_mercado, contrato_ate, protegido_ate, juvenil, formador)
      values (v_c.id, r.v->>'nome', r.v->>'nome_completo', coalesce(r.v->>'pais', 'Brasil'), (r.v->>'idade')::smallint, r.v->>'pos', r.v->'fam',
        array(select jsonb_array_elements_text(r.v->'at')::smallint), false,
        null, (r.v->>'salario_mercado')::int, null, v_l.temporada + 21 - (r.v->>'idade')::int, true, v_c.id)
      returning id into v_id;
    insert into jogadores_ocultos (jogador_id, tal) values (v_id, (r.v->>'tal')::smallint);
    n := n + 1;
  end loop;
  return case n when 0 then 'A peneira desta temporada não revelou ninguém.' when 1 then 'A peneira revelou 1 juvenil.' else 'A peneira revelou ' || n || ' juvenis.' end
    || case v_saiu when 0 then '' when 1 then ' Um garoto da escolinha saiu para abrir a vaga.' else ' ' || v_saiu || ' garotos da escolinha saíram para abrir as vagas.' end;
end $$;
revoke execute on function public.receber_jovens(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.receber_jovens(uuid, jsonb) to service_role;

-- confere: deve dar true
select prosrc like '%v_l.temporada < 2 and rodadas_completas%' as peneira_desde_a_rodada_1 from pg_proc where proname = 'receber_jovens';
