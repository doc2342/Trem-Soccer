-- Trem Soccer · 185: tirar jogador da lista de protegidos a qualquer hora, com a janela aberta ou não (pedido de um dirigente, aprovado em 27/11/2026).
-- Como usar: no painel do Supabase, abrir SQL Editor, colar este arquivo inteiro e clicar em Run. Pode ser executado mais de uma vez.
-- Precisa do 153 (o limite de 7, ou 8 com o prêmio da diretoria). Depois: publicar o site. Não precisa republicar função.

create or replace function public.proteger_jogador(p_jogador bigint, p_proteger boolean) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_j jogadores%rowtype;
  v_c clubes%rowtype;
  v_max int;
begin
  select * into v_j from jogadores where id = p_jogador;
  if v_j.id is null then raise exception 'Jogador não encontrado.'; end if;
  select * into v_c from clubes where id = v_j.clube_id;
  if v_c.dono is null or v_c.dono <> auth.uid() then raise exception 'Esse jogador não é do seu clube.'; end if;
  if p_proteger then
    if v_j.protegido then return; end if;
    v_max := 7 + case when public.premio_da_diretoria(v_c.id, (select temporada from ligas where id = v_c.liga_id)) >= 85 then 1 else 0 end;
    if (select count(*) from jogadores where clube_id = v_c.id and protegido) >= v_max then raise exception 'A lista de protegidos já tem % jogadores.', v_max; end if;
  end if; -- tirar da lista: a qualquer hora (antes do 185, só com a janela fechada)
  update jogadores set protegido = p_proteger where id = p_jogador;
end $$;
revoke execute on function public.proteger_jogador(bigint, boolean) from public, anon;
grant execute on function public.proteger_jogador(bigint, boolean) to authenticated;

-- confere: deve dar true
select not exists (select 1 from pg_proc where proname = 'proteger_jogador' and prosrc like '%janela_do_mercado%') as tirar_a_qualquer_hora;
