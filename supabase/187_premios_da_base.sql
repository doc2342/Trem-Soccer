-- Trem Soccer · 187: prêmios individuais da liga de base (pedido de um dirigente, aprovado em 27/11/2026).
-- Como usar: no painel do Supabase, abrir SQL Editor, colar este arquivo inteiro e clicar em Run. Pode ser executado mais de uma vez.
-- Precisa do 145 (é a premiar_liga_de_base dele, que o fechamento da temporada chama). Depois: publicar o site. Vale no fechamento da T1.
--
-- Em cada grupo da liga de base que termina, além dos 200 mil do título: artilheiro, garçom e melhor jogador (maior nota média entre os
-- que jogaram pelo menos metade das rodadas do grupo), 50 mil cada ao clube do jogador, pagos pelo fundo da liga. Ficam em
-- premios_individuais com premio base_artilheiro, base_garcom e base_melhor (comp = o grupo, como os da liga profissional).
-- Desempate: no artilheiro e no garçom, menos minutos; na nota, mais jogos.

create or replace function public.premiar_liga_de_base(p_liga bigint) returns text
language plpgsql security definer set search_path = public as $$
declare v_temp int; g record; v_c bigint; n int := 0; v_premio int := 200; v_ind int := 50; v_pago int := 0; ni int := 0; k int; r record; v_rod int;
begin
  if not (public.eh_admin() or coalesce(auth.role(), '') = 'service_role') then raise exception 'Só o administrador premia a liga de base.'; end if;
  select temporada into v_temp from ligas where id = p_liga;
  for g in select grupo from base_jogos where liga_id = p_liga and temporada = v_temp and fase is null group by grupo having bool_and(processada) loop
    continue when exists (select 1 from base_campeoes where liga_id = p_liga and temporada = v_temp and grupo = g.grupo);
    select t.clube into v_c from (
      select x.clube, sum(case when x.gp > x.gc then 3 when x.gp = x.gc then 1 else 0 end) as pts, sum(x.gp - x.gc) as saldo, sum(x.gp) as gp
        from (select casa as clube, gols_casa as gp, gols_fora as gc from base_jogos where liga_id = p_liga and temporada = v_temp and fase is null and grupo = g.grupo
              union all select fora, gols_fora, gols_casa from base_jogos where liga_id = p_liga and temporada = v_temp and fase is null and grupo = g.grupo) x
        group by x.clube order by 2 desc, 3 desc, 4 desc, 1 limit 1) t;
    continue when v_c is null;
    insert into base_campeoes (liga_id, temporada, grupo, clube_id) values (p_liga, v_temp, g.grupo, v_c);
    update financas set caixa = caixa + v_premio where clube_id = v_c;
    insert into lancamentos (clube_id, temporada, rodada, tipo, valor, descricao) values (v_c, v_temp, null, 'merito', v_premio, 'Fundo da liga: título da liga de base');
    n := n + 1;
    -- prêmios individuais do grupo (187)
    select count(distinct rodada) into v_rod from base_jogos where liga_id = p_liga and temporada = v_temp and fase is null and grupo = g.grupo;
    for r in
      with j as (
        select e->>'id' as id, e->>'n' as nome, e->>'p' as pos, case when (e->>'t')::int = 0 then b.casa else b.fora end as clube,
               coalesce((e->>'g')::int, 0) as gols, coalesce((e->>'a')::int, 0) as ass, (e->>'nota')::numeric as nota, coalesce((e->>'min')::int, 0) as min
          from base_jogos b, jsonb_array_elements(coalesce(b.dados->'jogadores', '[]'::jsonb)) e
         where b.liga_id = p_liga and b.temporada = v_temp and b.fase is null and b.grupo = g.grupo),
      s as (select id, max(nome) nome, max(pos) pos, (array_agg(clube order by clube))[1] clube, sum(gols) gols, sum(ass) ass, avg(nota) nota,
                   count(*) filter (where min > 0) jogos, sum(min) min from j group by id),
      premios as (
        (select 'base_artilheiro' premio, s.*, gols::numeric numero from s where gols > 0 order by gols desc, min, id limit 1)
        union all (select 'base_garcom', s.*, ass::numeric numero from s where ass > 0 order by ass desc, min, id limit 1)
        union all (select 'base_melhor', s.*, round(nota, 2) numero from s where nota is not null and jogos * 2 >= v_rod order by nota desc, jogos desc, id limit 1))
      select * from premios
    loop
      insert into premios_individuais (liga_id, temporada, comp, premio, jogador_id, jogador, pos, clube_id, valor, numero)
        values (p_liga, v_temp, g.grupo, r.premio, r.id, r.nome, r.pos, r.clube, v_ind, r.numero) on conflict do nothing;
      get diagnostics k = row_count;
      continue when k = 0 or r.clube is null;
      update financas set caixa = caixa + v_ind where clube_id = r.clube;
      insert into lancamentos (clube_id, temporada, rodada, tipo, valor, descricao) values (r.clube, v_temp, null, 'premio_individual', v_ind,
        'Prêmio individual da base: ' || r.nome || ' (' || case r.premio when 'base_artilheiro' then 'artilheiro' when 'base_garcom' then 'garçom' else 'melhor jogador' end || ')');
      v_pago := v_pago + v_ind; ni := ni + 1;
    end loop;
  end loop;
  if n > 0 or v_pago > 0 then
    perform set_config('trem.fundo', 'merito', true);
    update ligas set fundo_taca = fundo_taca - n * v_premio - v_pago where id = p_liga;
    perform set_config('trem.fundo', '', true);
  end if;
  return case when n = 0 then '' else n * v_premio || ' mil aos ' || n || ' campeões da liga de base' || case when ni > 0 then ' e ' || v_pago || ' mil em ' || ni || ' prêmios individuais da base' else '' end || '.' end;
end $$;

-- confere: deve dar true
select exists (select 1 from pg_proc where proname = 'premiar_liga_de_base' and prosrc like '%base_artilheiro%') as premios_da_base;
