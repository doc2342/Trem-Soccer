-- Trem Soccer · a base joga em dias próprios (dono, 15/12/2026; pedido de um amigo do dono).
-- Até aqui cada jogo da base (liga de base, Copinha, Libertadores Juvenil) nascia no mesmo dia e hora do jogo do profissional.
-- A partir da PRÓXIMA temporada, todo jogo da base que for criado anda para o dia seguinte, no mesmo horário; se o dia seguinte já tiver
-- jogo da liga (ou data reservada da copa, Libertadores, Sul-Americana ou playoff), para o dia anterior; se os dois tiverem, fica no seguinte.
-- Com a liga em seg/qua/dom, a base fica em ter/qui/sáb. A temporada em andamento segue como está (dono: "só na próxima temporada").
-- Um gatilho em base_jogos faz a conta na criação, então vale para todas as funções que criam jogos da base (montar_liga_de_base,
-- montar_copinha, copinha_avancar, montar_libertadores_juvenil, libertadores_juvenil_avancar) sem mexer nelas. Mudar o horário pelo admin
-- (156) continua andando tudo junto, pela mesma diferença.
-- Precisa do 61 (liga de base) já executado. Como usar: SQL Editor, colar este arquivo inteiro e Run. Pode rodar mais de uma vez.
-- Não precisa republicar função. Depois, publicar o site.

-- a partir de que temporada vale (fixada na primeira execução: a próxima)
alter table public.ligas add column if not exists base_dias_proprios_desde int;
update public.ligas set base_dias_proprios_desde = temporada + 1 where base_dias_proprios_desde is null;

-- o dia (em Brasília) tem jogo da liga ou data reservada no calendário da liga?
create or replace function public.dia_ocupado(p_liga bigint, p_dia date) returns boolean
language sql stable set search_path = public as $$
  select exists (select 1 from partidas where liga_id = p_liga and (inicio at time zone 'America/Sao_Paulo')::date = p_dia)
      or exists (select 1 from ligas l, lateral (
                   select x from jsonb_array_elements(case when jsonb_typeof(l.copa->'datas') = 'array' then l.copa->'datas' else '[]' end) x
                   union all select x from jsonb_array_elements(case when jsonb_typeof(l.copa#>'{lib,datas}') = 'array' then l.copa#>'{lib,datas}' else '[]' end) x
                   union all select x from jsonb_array_elements(case when jsonb_typeof(l.copa#>'{sul,datas}') = 'array' then l.copa#>'{sul,datas}' else '[]' end) x
                   union all select x from jsonb_array_elements(case when jsonb_typeof(l.copa->'playoffs') = 'array' then l.copa->'playoffs' else '[]' end) x) d
                 where l.id = p_liga and d.x->>'inicio' is not null and ((d.x->>'inicio')::timestamptz at time zone 'America/Sao_Paulo')::date = p_dia)
$$;

-- o horário do jogo da base que nasceria em p_inicio: dia seguinte, ou o anterior se o seguinte estiver ocupado
create or replace function public.dia_da_base(p_liga bigint, p_inicio timestamptz) returns timestamptz
language plpgsql stable set search_path = public as $$
declare d date := (p_inicio at time zone 'America/Sao_Paulo')::date;
begin
  if not public.dia_ocupado(p_liga, d + 1) then return p_inicio + interval '1 day'; end if;
  if not public.dia_ocupado(p_liga, d - 1) then return p_inicio - interval '1 day'; end if;
  return p_inicio + interval '1 day';
end $$;

create or replace function public.base_em_dia_proprio() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.inicio is not null and new.temporada >= (select base_dias_proprios_desde from ligas where id = new.liga_id) then
    new.inicio := public.dia_da_base(new.liga_id, new.inicio);
  end if;
  return new;
end $$;
drop trigger if exists base_em_dia_proprio on public.base_jogos;
create trigger base_em_dia_proprio before insert on public.base_jogos for each row execute function public.base_em_dia_proprio();

-- conferir: a partir de que temporada vale
select id, temporada, base_dias_proprios_desde from public.ligas order by id;
