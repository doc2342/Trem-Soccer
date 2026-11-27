-- Trem Soccer · 186: prêmios individuais iguais (pedido de um dirigente, aprovado em 27/11/2026).
-- Como usar: no painel do Supabase, abrir SQL Editor, colar este arquivo inteiro e clicar em Run. Pode ser executado mais de uma vez.
-- Precisa do 80 (é a premiar_temporada dele). Depois: nada (vale no fechamento da T1; os da T0 já foram pagos).
--
-- Artilheiro, garçom, melhor jogador, melhor goleiro e revelação de cada série do Brasil pagam 100 mil (eram 100 na A, com 200 para o
-- melhor jogador, e 60 na B); artilheiro e craque da copa seguem em 100. Em outro país continua só de honra. Sai do fundo da liga.

create or replace function public.premiar_temporada(p_liga bigint, p_merito jsonb default '[]'::jsonb) returns text
language plpgsql security definer set search_path = public as $$
declare
  v_t int; v_g text; v_div int; v_valor int; d jsonb; x jsonb; r record; v_min int;
  v_merito int := 0; v_ind int := 0; v_n int := 0;
begin
  if not (public.eh_admin() or coalesce(auth.role(), '') = 'service_role') then raise exception 'Sem permissão.'; end if;
  select temporada into v_t from ligas where id = p_liga for update;
  if v_t is null then return ''; end if;

  -- a) mérito
  if not exists (select 1 from lancamentos l join clubes c on c.id = l.clube_id where c.liga_id = p_liga and l.temporada = v_t and l.tipo = 'merito') then
    for r in select * from jsonb_to_recordset(coalesce(p_merito, '[]'::jsonb)) as m(clube_id bigint, valor int, descricao text) loop
      if r.valor > 0 and exists (select 1 from clubes where id = r.clube_id and liga_id = p_liga) then
        insert into lancamentos (clube_id, temporada, rodada, tipo, valor, descricao) values (r.clube_id, v_t, null, 'merito', r.valor, coalesce(r.descricao, 'Bônus de mérito'));
        update financas set caixa = caixa + r.valor where clube_id = r.clube_id;
        v_merito := v_merito + r.valor;
      end if;
    end loop;
    if v_merito > 0 then
      perform set_config('trem.fundo', 'merito', true);
      update ligas set fundo_taca = fundo_taca - v_merito where id = p_liga;
      perform set_config('trem.fundo', '', true);
    end if;
  end if;

  -- b) prêmios individuais
  if not exists (select 1 from premios_individuais where liga_id = p_liga and temporada = v_t) then
    for v_g in select distinct grupo from partidas where liga_id = p_liga and fase = 'liga' order by 1 loop
      v_div := coalesce((select min(divisao) from clubes where liga_id = p_liga and grupo = v_g), 2);
      v_valor := 100; -- 186: todo prêmio individual do profissional paga 100 mil (era 100 na A, 60 na B, 40 na C)
      if public.pais_do_grupo(v_g) <> 'Brasil' then v_valor := 0; end if; -- em outro país o prêmio é só de honra
      d := estatisticas_da_liga(p_liga, v_g);
      v_min := coalesce((d->>'minimo')::int, 3);
      x := d->'artilheiros'->0;
      if x is not null then insert into premios_individuais values (p_liga, v_t, v_g, 'artilheiro', x->>'id', x->>'nome', x->>'pos', (x->>'clube')::bigint, v_valor, (x->>'gols')::numeric) on conflict do nothing; end if;
      x := d->'assistencias'->0;
      if x is not null then insert into premios_individuais values (p_liga, v_t, v_g, 'garcom', x->>'id', x->>'nome', x->>'pos', (x->>'clube')::bigint, v_valor, (x->>'ass')::numeric) on conflict do nothing; end if;
      x := d->'notas'->0;
      if x is not null then insert into premios_individuais values (p_liga, v_t, v_g, 'melhor', x->>'id', x->>'nome', x->>'pos', (x->>'clube')::bigint, v_valor, (x->>'nota')::numeric) on conflict do nothing; end if;
      x := d->'goleiros'->0;
      if x is not null then insert into premios_individuais values (p_liga, v_t, v_g, 'goleiro', x->>'id', x->>'nome', x->>'pos', (x->>'clube')::bigint, v_valor, (x->>'sem')::numeric) on conflict do nothing; end if;
      x := melhor_nota(p_liga, v_g, 21, null, v_min);
      if x is not null then insert into premios_individuais values (p_liga, v_t, v_g, 'revelacao', x->>'id', x->>'nome', x->>'pos', (x->>'clube')::bigint, v_valor, (x->>'nota')::numeric) on conflict do nothing; end if;
    end loop;
    if exists (select 1 from partidas where liga_id = p_liga and fase = 'copa') then
      x := estatisticas_da_liga(p_liga, 'COPA')->'artilheiros'->0;
      if x is not null then insert into premios_individuais values (p_liga, v_t, 'COPA', 'artilheiro', x->>'id', x->>'nome', x->>'pos', (x->>'clube')::bigint, 100, (x->>'gols')::numeric) on conflict do nothing; end if;
      x := coalesce(melhor_nota(p_liga, 'COPA', null, 4, 2), melhor_nota(p_liga, 'COPA', null, 4, 1));
      if x is not null then insert into premios_individuais values (p_liga, v_t, 'COPA', 'craque', x->>'id', x->>'nome', x->>'pos', (x->>'clube')::bigint, 100, (x->>'nota')::numeric) on conflict do nothing; end if;
    end if;
    for r in select * from premios_individuais where liga_id = p_liga and temporada = v_t and clube_id is not null and valor > 0 loop
      insert into lancamentos (clube_id, temporada, rodada, tipo, valor, descricao) values (r.clube_id, v_t, null, 'premio_individual', r.valor,
        'Prêmio individual: ' || r.jogador || ' (' || (case r.premio when 'artilheiro' then 'artilheiro' when 'garcom' then 'garçom' when 'melhor' then 'melhor jogador'
          when 'goleiro' then 'melhor goleiro' when 'revelacao' then 'revelação' else 'craque da copa' end) || ')');
      update financas set caixa = caixa + r.valor where clube_id = r.clube_id;
      v_ind := v_ind + r.valor; v_n := v_n + 1;
    end loop;
    if v_ind > 0 then
      perform set_config('trem.fundo', 'premios', true);
      update ligas set fundo_taca = fundo_taca - v_ind where id = p_liga;
      perform set_config('trem.fundo', '', true);
    end if;
  end if;
  return 'Fundo da liga: ' || v_merito || ' mil em bônus de mérito e ' || v_ind || ' mil em ' || v_n || ' prêmios individuais.';
end $$;

-- confere: deve dar true
select exists (select 1 from pg_proc where proname = 'premiar_temporada' and prosrc like '%v_valor := 100;%') as premios_iguais;
