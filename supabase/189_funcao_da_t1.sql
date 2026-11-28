-- Trem Soccer · 189: função da T1 (dono, 27/11/2026). Uma vez, até a 1ª rodada da T1, o perfil de cada jogador puxa para uma função.
-- Como usar: no painel do Supabase, abrir SQL Editor, colar este arquivo inteiro e clicar em Run. Pode ser executado mais de uma vez.
-- Precisa do 172 (atributos da T1). Rodar depois da virada T0→T1. Depois: publicar o site. Não precisa republicar função.
--
-- 1. O dirigente escolhe a função de cada jogador dele (escolher_funcao) enquanto a liga não aplicou as funções.
-- 2. O administrador clica "Aplicar as funções da T1" antes da 1ª rodada: o admin.html calcula cada perfil (src/papeis.js,
--    redistribuirPorPapel: soma dos atributos e nota na posição iguais, cada atributo anda no máximo 8) e grava aqui (aplicar_funcoes).
--    Quem o dirigente não escolheu fica na melhor função do perfil de hoje; bot e dono inativo, função sorteada (a padrão com peso 0,4).
--    A conta é do admin para ninguém mandar atributos inventados; o dirigente só escolhe a função.

alter table public.jogadores add column if not exists funcao_t1 text;  -- função escolhida pelo dirigente (null = automática)
alter table public.ligas add column if not exists funcoes_aplicadas boolean not null default false;

create or replace function public.escolher_funcao(p_jogador bigint, p_papel text) returns void
language plpgsql security definer set search_path = public as $$
declare v_j jogadores%rowtype; v_c clubes%rowtype; v_l ligas%rowtype;
begin
  select * into v_j from jogadores where id = p_jogador;
  if v_j.id is null then raise exception 'Jogador não encontrado.'; end if;
  select * into v_c from clubes where id = v_j.clube_id;
  if v_c.dono is null or v_c.dono <> auth.uid() then raise exception 'Esse jogador não é do seu clube.'; end if;
  select * into v_l from ligas where id = v_c.liga_id;
  if v_l.temporada <> 1 or v_l.funcoes_aplicadas then raise exception 'A escolha das funções da T1 já fechou.'; end if;
  if p_papel is not null and (length(p_papel) > 30 or p_papel !~ '^[a-z]+$') then raise exception 'Função desconhecida.'; end if;
  update jogadores set funcao_t1 = p_papel where id = p_jogador;
end $$;
revoke execute on function public.escolher_funcao(bigint, text) from public, anon;
grant execute on function public.escolher_funcao(bigint, text) to authenticated;

-- p_lista: [{ "id": 123, "at": [25 números], "papel": "mezzala" }], em lotes; p_fim fecha a escolha. Devolve quantos mudaram.
create or replace function public.aplicar_funcoes(p_liga bigint, p_lista jsonb, p_fim boolean default false) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not public.eh_admin() then raise exception 'Só o administrador aplica as funções.'; end if;
  if (select funcoes_aplicadas from ligas where id = p_liga) then raise exception 'As funções da T1 já foram aplicadas.'; end if;
  update jogadores j set
      at = (select array_agg(least(50, greatest(1, v::int))::smallint order by o) from jsonb_array_elements_text(x.at) with ordinality as t(v, o)),
      funcao_t1 = x.papel
    from jsonb_to_recordset(coalesce(p_lista, '[]'::jsonb)) as x(id bigint, at jsonb, papel text)
    where j.id = x.id and jsonb_array_length(x.at) = 25 and array_length(j.at, 1) = 25
      and j.clube_id in (select id from clubes where liga_id = p_liga);
  get diagnostics n = row_count;
  if p_fim then update ligas set funcoes_aplicadas = true where id = p_liga; end if;
  return n;
end $$;
revoke execute on function public.aplicar_funcoes(bigint, jsonb, boolean) from public, anon;
grant execute on function public.aplicar_funcoes(bigint, jsonb, boolean) to authenticated;

-- confere: deve dar true
select exists (select 1 from information_schema.columns where table_name = 'jogadores' and column_name = 'funcao_t1')
   and exists (select 1 from pg_proc where proname = 'aplicar_funcoes') as funcao_da_t1;
