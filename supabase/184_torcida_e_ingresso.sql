-- Trem Soccer · 184: ingresso pela procura, ajuste do dono e prestígio pela campanha (virada T0→T1, 27/11/2026; aprovado em 17/11).
-- Como usar: no painel do Supabase, abrir SQL Editor, colar este arquivo inteiro e clicar em Run. Pode ser executado mais de uma vez.
-- Precisa do 132 (definir_publico), do 114 (preco_do_jogo) e do 159 (atualizar_torcidas). Rodar ANTES da virada T0→T1 (o prestígio novo
-- vale já para a campanha da T0). Depois: publicar o site. Não precisa republicar função.
--
-- 1. Ingresso pela procura: o preço do jogo em casa é o da divisão × a raiz de procura ÷ lugares, entre 70% e 160%. A procura é a conta do
--    público sem o sorteio (torcida, humor, visitante, atração do jogo e bônus do estádio). A raiz, e não a razão inteira: com a razão, a
--    bilheteria de um estádio lotado seria procura × preço base com qualquer tamanho, e ampliar o estádio não renderia mais nada.
--    Copa e playoff continuam mais caros por cima (preco_do_jogo). Final em sede: sem mudança. O carnê (sócio-torcedor) não muda.
-- 2. Ajuste do dono: de −20% a +20% sobre o preço automático, fica até ele mudar (clubes.ajuste_ingresso, 0 = automático).
--    Ingresso acima do automático afasta torcedor na mesma proporção (+20% → público ÷ 1,2, até o limite de lugares); abaixo, atrai.
-- 3. Prestígio (torcida_fator) pela campanha das últimas temporadas, não só pela divisão: cada virada guarda 80% do que o clube tinha
--    acima de 1 (o peso de uma temporada cai à metade em ~3) e soma a campanha que acabou: Série A do campeão (+0,10) ao último (−0,03);
--    Série B de quem subiu ou foi campeão (+0,03), dos outros do melhor (+0,01) ao último (−0,03); copa campeão +0,08, vice +0,03.

alter table public.clubes add column if not exists ajuste_ingresso numeric not null default 0;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'clubes_ajuste_ingresso_faixa') then
    alter table public.clubes add constraint clubes_ajuste_ingresso_faixa check (ajuste_ingresso between -0.2 and 0.2);
  end if;
end $$;

-- procura ÷ lugares do jogo em casa (1 = lota sem sobrar ninguém)
create or replace function public.procura_do_jogo(p_partida bigint) returns numeric
language sql stable security definer set search_path = public as $$
  select (coalesce(c.torcida, 0) * (0.85 + 0.3 * coalesce(c.humor, 8) / 16) + 0.1 * coalesce(f.torcida, 0))
         * public.atracao_do_jogo(p.id) * public.bonus_do_estadio(c.estadio_nivel) / greatest(1, public.lugares_do_estadio(c.estadio_nivel))
    from partidas p join clubes c on c.id = p.casa left join clubes f on f.id = p.fora where p.id = p_partida
$$;

-- preço pela procura (70% a 160%) × ajuste do dono; final em sede: 1
create or replace function public.fator_do_ingresso(p_partida bigint) returns numeric
language sql stable security definer set search_path = public as $$
  select case when p.sede is not null then 1
              else least(1.6, greatest(0.7, sqrt(greatest(0, public.procura_do_jogo(p.id))))) * (1 + coalesce(c.ajuste_ingresso, 0)) end
    from partidas p join clubes c on c.id = p.casa where p.id = p_partida
$$;
grant execute on function public.procura_do_jogo(bigint) to anon, authenticated, service_role;
grant execute on function public.fator_do_ingresso(bigint) to anon, authenticated, service_role;

-- o do 114 (copa e playoff mais caros) × o fator acima; é o que o lancar_rodada multiplica pelo ingresso da divisão
create or replace function public.preco_do_jogo(p_partida bigint) returns numeric language sql stable set search_path = public as $$
  select case when p.fase in ('copa', 'lib') then (array[1, 1, 1.15, 1.3, 1.5, 2])[least(6, greatest(1, coalesce(p.copa_fase, 1)))]
              when p.fase = 'liga' then 1 when p.fase = 'final' then 1.5 else 1.25 end * coalesce(public.fator_do_ingresso(p.id), 1)
    from partidas p where p.id = p_partida
$$;

-- o do 132, com o ajuste do dono no público em casa
create or replace function public.definir_publico(p_partida bigint) returns int
language plpgsql security definer set search_path = public as $$
declare
  v_p partidas%rowtype; v_l ligas%rowtype; v_c clubes%rowtype; v_f clubes%rowtype;
  v_lugares int; v_carne int; v_publico int;
begin
  if not (public.eh_admin() or coalesce(auth.role(), '') = 'service_role') then raise exception 'Sem permissão.'; end if;
  select * into v_p from partidas where id = p_partida for update;
  if v_p.id is null then return null; end if;
  if v_p.publico is not null then return v_p.publico; end if;
  select * into v_l from ligas where id = v_p.liga_id;
  select * into v_c from clubes where id = v_p.casa;
  if v_p.sede is not null then
    select * into v_f from clubes where id = v_p.fora;
    v_publico := least(lugares_da_sede(v_p.sede), round(
      (coalesce(v_c.torcida, 0) * (0.85 + 0.3 * coalesce(v_c.humor, 8) / 16) + coalesce(v_f.torcida, 0) * (0.85 + 0.3 * coalesce(v_f.humor, 8) / 16))
      * case chave_da_final(v_p.fase, v_p.grupo, v_p.copa_fase) when 'LIB' then 2.5 when 'COPA' then 2.0 when 'SUL' then 1.8 else 1.5 end
      * (0.9 + 0.2 * random())));
  else
    v_lugares := lugares_do_estadio(v_c.estadio_nivel);
    v_carne := case when v_p.fase = 'liga' and v_c.carne_temporada is not distinct from v_l.temporada then least(v_c.carne, v_lugares) else 0 end;
    v_publico := least(v_lugares, greatest(v_carne,
      round((v_c.torcida * (0.85 + 0.3 * v_c.humor / 16) * (0.9 + 0.2 * random())
        + 0.1 * (select torcida from clubes where id = v_p.fora)) * atracao_do_jogo(p_partida) * bonus_do_estadio(v_c.estadio_nivel)
        / (1 + coalesce(v_c.ajuste_ingresso, 0)))));
  end if;
  update partidas set publico = v_publico where id = p_partida;
  return v_publico;
end $$;

-- o dono escolhe o ajuste (−20% a +20%, de 5 em 5 na tela; 0 = automático)
create or replace function public.definir_ajuste_ingresso(p_clube bigint, p_ajuste numeric) returns numeric
language plpgsql security definer set search_path = public as $$
declare v numeric := round(least(0.2, greatest(-0.2, coalesce(p_ajuste, 0))), 2);
begin
  if not (public.eh_admin() or exists (select 1 from clubes where id = p_clube and dono = auth.uid())) then
    raise exception 'Só o dirigente do clube muda o preço do ingresso.';
  end if;
  update clubes set ajuste_ingresso = v where id = p_clube;
  return v;
end $$;
revoke execute on function public.definir_ajuste_ingresso(bigint, numeric) from public, anon;
grant execute on function public.definir_ajuste_ingresso(bigint, numeric) to authenticated;

-- prestígio pela campanha (o do 159 somava sempre: +0,03 a todo clube da A, até o último)
create or replace function public.atualizar_torcidas(p_liga bigint) returns integer
language plpgsql security definer set search_path = public as $$
declare v_t int; n int;
begin
  if not (public.eh_admin() or coalesce(auth.role(), '') = 'service_role') then raise exception 'Sem permissão.'; end if;
  select temporada into v_t from ligas where id = p_liga;
  update clubes c set torcida_fator_temporada = v_t,
      torcida_fator = least(2.15, greatest(1, 1 + 0.8 * (c.torcida_fator - 1)
        + case h.divisao when 1 then case when h.posicao = 1 then 0.10 else 0.05 - 0.08 * (h.posicao - 2) / greatest(1, h.n - 2) end
                         when 2 then case when h.destino in ('subiu', 'campeão') then 0.03 else 0.01 - 0.04 * (h.posicao - 1) / greatest(1, h.n - 1) end
                         else case when h.posicao = 1 then 0 else -0.04 end end
        + case h.copa when 'campeão' then 0.08 when 'vice' then 0.03 else 0 end))
    from (select x.*, count(*) over (partition by x.grupo) n from historico x where x.liga_id = p_liga and x.temporada = v_t - 1) h
    where h.clube_id = c.id and c.torcida_fator_temporada is distinct from v_t;
  get diagnostics n = row_count;
  return n;
end $$;

-- confere: deve dar true
select exists (select 1 from information_schema.columns where table_name = 'clubes' and column_name = 'ajuste_ingresso')
   and exists (select 1 from pg_proc where proname = 'fator_do_ingresso') and exists (select 1 from pg_proc where proname = 'definir_ajuste_ingresso') as torcida_e_ingresso;
