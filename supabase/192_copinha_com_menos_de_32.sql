-- Trem Soccer · 192: Copinha com menos de 32 clubes, como a Copa do 182 (dono, 28/11/2026).
-- Como usar: no painel do Supabase, abrir SQL Editor, colar este arquivo inteiro e clicar em Run. Pode ser executado mais de uma vez.
-- Precisa do 103 (chave fixa) e do 114 (guardados fora). Depois: nada; o fim deste arquivo já monta a Copinha da temporada atual.
--
-- montar_copinha só montava com 33 a 64 clubes (preliminar e fase de 32); na T1 são 28 e ela desistia calada. Agora, com 17 a 32,
-- os jogos começam na primeira fase (fase 2, na data dela) e os que sobram entram direto nas oitavas, sorteados como sempre foi na Copinha.
-- copa.copinha_chave32 guarda então as 16 vagas das oitavas (-k = vencedor do jogo k; positivo = direto) e copa.copinha_entra = 3.
-- copinha_avancar junta os diretos na fase em que eles entram (antes, fixo na preliminar).

create or replace function public.montar_copinha(p_liga bigint) returns int
language plpgsql security definer set search_path = public as $$
declare v_l ligas%rowtype; v_ids bigint[]; n int; v_fase int; v_jogos int; k int; v_ini timestamptz; v_vagas jsonb;
begin
  select * into v_l from ligas where id = p_liga;
  if v_l.copa is null or jsonb_typeof(v_l.copa->'datas') is distinct from 'array' then return 0; end if;
  if exists (select 1 from base_jogos where liga_id = p_liga and temporada = v_l.temporada and fase = 'copinha') then return 0; end if;
  select array_agg(id order by random()) into v_ids from clubes where liga_id = p_liga and pais = 'Brasil' and grupo <> 'X';
  n := coalesce(array_length(v_ids, 1), 0);
  if n < 17 or n > 64 then return 0; end if;
  v_fase := case when n > 32 then 1 else 2 end;           -- 33 a 64: preliminar; 17 a 32: primeira fase
  v_jogos := n - case when n > 32 then 32 else 16 end;    -- quem não joga entra direto na fase seguinte
  v_ini := greatest(coalesce((v_l.copa->'datas'->(v_fase - 1)->>'inicio')::timestamptz, now()), now());
  for k in 1..v_jogos loop
    insert into base_jogos (liga_id, temporada, grupo, rodada, casa, fora, inicio, fase, copinha_fase, chave)
      values (p_liga, v_l.temporada, 'COPINHA', 100 + v_fase, v_ids[2 * k - 1], v_ids[2 * k], v_ini, 'copinha', v_fase, k);
  end loop;
  select jsonb_agg(v order by random()) into v_vagas
    from (select -g::bigint as v from generate_series(1, v_jogos) g union all select unnest(v_ids[2 * v_jogos + 1 : n])) t;
  update ligas set copa = copa || jsonb_build_object('copinha_diretos', coalesce(to_jsonb(v_ids[2 * v_jogos + 1 : n]), '[]'::jsonb),
    'copinha_chave32', v_vagas, 'copinha_entra', v_fase + 1) where id = p_liga;
  return v_jogos;
end $$;
revoke execute on function public.montar_copinha(bigint) from public, anon, authenticated;

create or replace function public.copinha_avancar(p_liga bigint) returns text
language plpgsql security definer set search_path = public as $$
declare v_l ligas%rowtype; v_f int; v_ent int; v_fixa boolean; v_ids bigint[]; n int; k int; v_ini timestamptz; v_fim record;
begin
  if not (public.eh_admin() or coalesce(auth.role(), '') = 'service_role') then raise exception 'Sem permissão.'; end if;
  perform pg_advisory_xact_lock(7070, p_liga::int); -- duas chamadas juntas não sorteiam a mesma fase duas vezes
  select * into v_l from ligas where id = p_liga;
  v_ent := coalesce((v_l.copa->>'copinha_entra')::int, 2) - 1; -- 192: a fase de onde saem os que se juntam aos diretos
  select max(copinha_fase) into v_f from base_jogos where liga_id = p_liga and temporada = v_l.temporada and fase = 'copinha';
  if v_f is null then return ''; end if;
  if exists (select 1 from base_jogos where liga_id = p_liga and temporada = v_l.temporada and fase = 'copinha' and copinha_fase = v_f and (not processada or vencedor is null)) then return ''; end if;
  if v_f >= 6 then
    select vencedor, case when vencedor = casa then fora else casa end as vice into v_fim
      from base_jogos where liga_id = p_liga and temporada = v_l.temporada and fase = 'copinha' and copinha_fase = v_f limit 1;
    insert into base_campeoes (liga_id, temporada, grupo, clube_id) values (p_liga, v_l.temporada, 'COPINHA', v_fim.vencedor) on conflict do nothing;
    if not found then return ''; end if;
    update financas set caixa = caixa + 200 where clube_id = v_fim.vencedor;
    update financas set caixa = caixa + 100 where clube_id = v_fim.vice;
    insert into lancamentos (clube_id, temporada, rodada, tipo, valor, descricao) values
      (v_fim.vencedor, v_l.temporada, null, 'merito', 200, 'Fundo da liga: título da Copinha'),
      (v_fim.vice, v_l.temporada, null, 'merito', 100, 'Fundo da liga: vice da Copinha');
    perform set_config('trem.fundo', 'merito', true);
    update ligas set fundo_taca = fundo_taca - 300 where id = p_liga;
    perform set_config('trem.fundo', '', true);
    return 'Copinha encerrada.';
  end if;
  v_fixa := not exists (select 1 from base_jogos where liga_id = p_liga and temporada = v_l.temporada and fase = 'copinha' and copinha_fase = v_f and chave is null);
  select array_agg(x order by ordem nulls last, random()) into v_ids from (
    select vencedor as x, case when v_f = v_ent then (select c.o from jsonb_array_elements_text(v_l.copa->'copinha_chave32') with ordinality c(v, o) where c.v::bigint = -chave) else chave::bigint end as ordem
      from base_jogos where liga_id = p_liga and temporada = v_l.temporada and fase = 'copinha' and copinha_fase = v_f
    union all
    select (e.value)::bigint, (select c.o from jsonb_array_elements_text(v_l.copa->'copinha_chave32') with ordinality c(v, o) where c.v::bigint = (e.value)::bigint)
      from jsonb_array_elements_text(coalesce(v_l.copa->'copinha_diretos', '[]'::jsonb)) e where v_f = v_ent) t;
  n := coalesce(array_length(v_ids, 1), 0);
  if n < 2 then return ''; end if;
  v_ini := greatest(coalesce((v_l.copa->'datas'->v_f->>'inicio')::timestamptz, now()), now());
  for k in 1..(n / 2) loop
    insert into base_jogos (liga_id, temporada, grupo, rodada, casa, fora, inicio, fase, copinha_fase, chave)
      values (p_liga, v_l.temporada, 'COPINHA', 101 + v_f, v_ids[2 * k - 1], v_ids[2 * k], v_ini, 'copinha', v_f + 1, case when v_fixa then k end);
  end loop;
  return 'Copinha: fase ' || (v_f + 1) || case when v_fixa then ' montada pela chave.' else ' sorteada.' end;
end $$;
revoke execute on function public.copinha_avancar(bigint) from public, anon, authenticated;
grant execute on function public.copinha_avancar(bigint) to service_role;

-- monta a Copinha da temporada atual (não faz nada se ela já existe); deve mostrar quantos jogos tem a primeira fase (12 com 28 clubes)
select montar_copinha(id) as jogos_da_copinha from ligas order by id desc limit 1;
