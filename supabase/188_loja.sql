-- Trem Soccer · 188: loja do clube (aprovada em 17/11 por um dirigente; números decididos pelo dono em 27/11).
-- Como usar: no painel do Supabase, abrir SQL Editor, colar este arquivo inteiro e clicar em Run. Pode ser executado mais de uma vez.
-- Precisa do 169 (iniciar_obra), do 167 (concluir_obras), do 117 (manutencao_por_temporada) e do 184 (prestígio). Depois: publicar o site.
-- Não precisa republicar função: a receita entra por um gatilho quando a partida de liga lança o dinheiro (partidas.financeiro).
--
-- Estrutura nova, níveis 1 a 5, com obra no canteiro das estruturas (uma por vez, ao lado do estádio), mesmo preço e prazo do CT
-- (250 mil a 4 mi; 2 a 26 dias). A loja vende a cada rodada de liga do clube, em casa ou fora:
--   torcida × (0,85 + 0,3 × humor ÷ 16) × prestígio (torcida_fator) × gasto por torcedor do nível (R$ 1,00 / 1,80 / 2,60 / 3,60 / 4,80).
--   Torcida de 14 mil na Série B (14 rodadas): nível 1 ~0,2 mi, nível 5 ~1 mi por temporada; na Série A (20 mil, 22 rodadas), nível 5 ~2 mi.
-- Manutenção: 5% do que a loja custou até o nível dela, por temporada (as outras estruturas pagam 20%), cobrada com as demais nas rodadas.

alter table public.clubes add column if not exists loja_nivel int not null default 0;

create or replace function public.gasto_na_loja(p_nivel int) returns numeric language sql immutable as $$
  select (array[0, 1.0, 1.8, 2.6, 3.6, 4.8])[least(5, greatest(0, coalesce(p_nivel, 0))) + 1]::numeric
$$;
-- receita de uma rodada (mil)
create or replace function public.receita_da_loja(p_clube bigint) returns int language sql stable security definer set search_path = public as $$
  select coalesce(round(c.torcida * (0.85 + 0.3 * coalesce(c.humor, 8) / 16) * coalesce(c.torcida_fator, 1) * public.gasto_na_loja(c.loja_nivel) / 1000.0), 0)::int
    from clubes c where c.id = p_clube
$$;
grant execute on function public.gasto_na_loja(int) to anon, authenticated, service_role;
grant execute on function public.receita_da_loja(bigint) to anon, authenticated, service_role;

-- a partida de liga lançou o dinheiro (lancar_rodada põe financeiro = true): a loja dos dois clubes vende
create or replace function public.loja_vende() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_id bigint; v int; v_t int;
begin
  select temporada into v_t from ligas where id = new.liga_id;
  foreach v_id in array array[new.casa, new.fora] loop
    v := public.receita_da_loja(v_id);
    if v > 0 then
      update financas set caixa = caixa + v where clube_id = v_id;
      insert into lancamentos (clube_id, temporada, rodada, tipo, valor, descricao) values (v_id, v_t, new.rodada, 'loja', v, 'Loja do clube');
    end if;
  end loop;
  return new;
end $$;
drop trigger if exists loja_vende on public.partidas;
create trigger loja_vende after update of financeiro on public.partidas
  for each row when (new.financeiro and not coalesce(old.financeiro, false) and new.fase = 'liga') execute function public.loja_vende();

-- o do 169, com a loja
create or replace function public.iniciar_obra(p_estrutura text, p_modelo text default null, p_cidade text default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_c clubes%rowtype;
  v_l ligas%rowtype;
  v_nivel int; v_custo int; v_taxa int := 0; v_caixa int; v_troca jsonb := '{}'::jsonb;
begin
  select * into v_c from clubes where id = public.meu_clube() for update;
  if v_c.id is null then raise exception 'Você não tem clube.'; end if;
  if p_estrutura not in ('ct', 'medico', 'fisio', 'base', 'loja', 'estadio') then raise exception 'Estrutura desconhecida.'; end if;
  if p_estrutura <> 'estadio' and (p_modelo is not null or p_cidade is not null) then raise exception 'Modelo e cidade só valem para o estádio.'; end if;
  if p_estrutura = 'estadio' then v_troca := troca_do_estadio(v_c.id, p_modelo, p_cidade); end if;
  if exists (select 1 from obras where clube_id = v_c.id and not concluida and (estrutura in ('estadio', 'estadio_modelo')) = (p_estrutura = 'estadio')) then
    raise exception '%', case when p_estrutura = 'estadio' then 'O estádio já está em obra.' else 'Já há uma obra de estrutura em andamento: cabe uma de estrutura e uma do estádio ao mesmo tempo.' end;
  end if;
  v_nivel := 1 + case p_estrutura when 'ct' then v_c.ct_nivel when 'medico' then v_c.medico_nivel when 'fisio' then v_c.fisio_nivel
    when 'base' then v_c.base_nivel when 'loja' then v_c.loja_nivel else v_c.estadio_nivel end;
  if v_nivel > (case when p_estrutura = 'estadio' then 8 else 5 end) then raise exception 'Essa estrutura já está no nível máximo.'; end if;
  v_custo := custo_da_obra(p_estrutura, v_nivel);
  if v_troca <> '{}'::jsonb and v_nivel > 2 then v_taxa := round(0.5 * v_custo); end if; -- a primeira ampliação troca de graça
  select caixa into v_caixa from financas where clube_id = v_c.id;
  if coalesce(v_caixa, 0) < v_custo + v_taxa then raise exception 'Caixa insuficiente: a obra custa % mil e o caixa é de % mil.', v_custo + v_taxa, coalesce(v_caixa, 0); end if;
  select * into v_l from ligas where id = v_c.liga_id;
  update financas set caixa = caixa - v_custo - v_taxa where clube_id = v_c.id;
  insert into lancamentos (clube_id, temporada, rodada, tipo, valor, descricao)
    values (v_c.id, v_l.temporada, null, 'obra', -(v_custo + v_taxa), 'Obra: ' || p_estrutura || ' para o nível ' || v_nivel || case when v_taxa > 0 then ' + troca de modelo/cidade' else '' end);
  insert into obras (clube_id, estrutura, nivel_alvo, custo, rodadas_total, rodadas_restantes)
    values (v_c.id, p_estrutura, v_nivel, v_custo + v_taxa, prazo_da_obra(v_nivel), prazo_da_obra(v_nivel));
  if v_troca <> '{}'::jsonb then
    update clubes set estadio_visual = (coalesce(estadio_visual, '{}'::jsonb) - 'modelo_alvo' - 'cidade_alvo') || v_troca where id = v_c.id;
  end if;
end $$;
revoke execute on function public.iniciar_obra(text, text, text) from public, anon;
grant execute on function public.iniciar_obra(text, text, text) to authenticated;

-- o do 167, com a loja
create or replace function public.concluir_obras() returns int
language plpgsql security definer set search_path = public as $$
declare v_o obras%rowtype; n int := 0;
begin
  for v_o in select * from obras where not concluida and termina_em <= now() for update loop
    update obras set rodadas_restantes = 0, concluida = true where id = v_o.id;
    update clubes set
      ct_nivel = case when v_o.estrutura = 'ct' then v_o.nivel_alvo else ct_nivel end,
      medico_nivel = case when v_o.estrutura = 'medico' then v_o.nivel_alvo else medico_nivel end,
      fisio_nivel = case when v_o.estrutura = 'fisio' then v_o.nivel_alvo else fisio_nivel end,
      base_nivel = case when v_o.estrutura = 'base' then v_o.nivel_alvo else base_nivel end,
      loja_nivel = case when v_o.estrutura = 'loja' then v_o.nivel_alvo else loja_nivel end,
      estadio_nivel = case when v_o.estrutura = 'estadio' then v_o.nivel_alvo else estadio_nivel end
    where id = v_o.clube_id;
    n := n + 1;
  end loop;
  update obras o set rodadas_restantes = r.dias
    from (select o2.id, greatest(1, ceil(extract(epoch from o2.termina_em - now()) / (3600 * horas_do_dia(c.liga_id))))::int dias
          from obras o2 join clubes c on c.id = o2.clube_id where not o2.concluida and o2.termina_em > now()) r
    where o.id = r.id and o.rodadas_restantes <> r.dias;
  return n;
end $$;

-- o do 117, com a loja
create or replace function public.manutencao_por_temporada(p_clube bigint) returns int language sql stable set search_path = public as $$
  select (round(0.20 * (select coalesce(sum((array[0, 250, 750, 1750, 3750, 7750])[n + 1]), 0)
      from clubes c, unnest(array[c.ct_nivel, c.medico_nivel, c.fisio_nivel, c.base_nivel]) n where c.id = p_clube))
    + round(0.04 * coalesce((select (array[0, 1500, 4500, 9500, 17500, 29500, 49500, 79500])[least(8, greatest(1, c.estadio_nivel))] from clubes c where c.id = p_clube), 0))
    + coalesce((select public.manutencao_extra_do_estadio(c.estadio_nivel) from clubes c where c.id = p_clube), 0)
    + round(0.05 * coalesce((select (array[0, 250, 750, 1750, 3750, 7750])[least(5, greatest(0, c.loja_nivel)) + 1] from clubes c where c.id = p_clube), 0)))::int -- loja: 5% do que custou (188)
$$;

-- confere: deve dar true
select exists (select 1 from information_schema.columns where table_name = 'clubes' and column_name = 'loja_nivel')
   and exists (select 1 from pg_trigger where tgname = 'loja_vende') and exists (select 1 from pg_proc where proname = 'iniciar_obra' and prosrc like '%loja%') as loja;
