-- Trem Soccer · 190: aplicar as funções da T1 depois de rodadas jogadas, sem custo de entrosamento (dono, 28/11/2026).
-- Como usar: no painel do Supabase, abrir SQL Editor, colar este arquivo inteiro e clicar em Run. Pode ser executado mais de uma vez.
-- Precisa do 189. Depois: nada (o site já está publicado).
--
-- A T1 começa antes de todos escolherem: a escolha fica aberta até o administrador aplicar (no dia combinado com a turma). Trocar de papel
-- custa entrosamento (164: papel_jogado diferente do papel da partida); quem jogou as primeiras rodadas num papel e muda pela função
-- escolhida pagaria 3 jogos. A aplicação agora zera o papel do último jogo de cada jogador que recebe o perfil novo.

create or replace function public.aplicar_funcoes(p_liga bigint, p_lista jsonb, p_fim boolean default false) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not public.eh_admin() then raise exception 'Só o administrador aplica as funções.'; end if;
  if (select funcoes_aplicadas from ligas where id = p_liga) then raise exception 'As funções da T1 já foram aplicadas.'; end if;
  update jogadores j set
      at = (select array_agg(least(50, greatest(1, v::int))::smallint order by o) from jsonb_array_elements_text(x.at) with ordinality as t(v, o)),
      funcao_t1 = x.papel,
      papel_jogado = null -- 190: a troca pela função escolhida não custa entrosamento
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
select exists (select 1 from pg_proc where proname = 'aplicar_funcoes' and prosrc like '%papel_jogado = null%') as funcoes_sem_entrosamento;
