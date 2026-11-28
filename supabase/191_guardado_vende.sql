-- Trem Soccer · 191: clube guardado vende pela multa, como um bot (dono, 28/11/2026).
-- Como usar: no painel do Supabase, abrir SQL Editor, colar este arquivo inteiro e clicar em Run. Pode ser executado mais de uma vez.
-- Precisa do 152 (vitrine). Depois: nada (o site e a função "mercado" já tratam o clube guardado como bot).
--
-- Até aqui (114) o clube guardado ficava congelado: ninguém entrava nem saía. Agora o jogador dele SAI pela multa rescisória, com as
-- regras de comprar de bot (2 por temporada, 1 por janela; o clube recebe um jogador gerado no lugar). Continua proibido:
--   - entrar num clube guardado (empréstimo, venda automática, mercado dos bots: esses já escolhem só clubes fora do X);
--   - sair da vitrine (também no grupo X) fora do leilão: a multa não pula o leilão.
-- O mercado dos bots não compra dos guardados (a função "mercado" lê só clubes fora do X).

create or replace function public.guardado_congelado() returns trigger
language plpgsql set search_path = public as $$
declare
  v_leilao boolean := coalesce(current_setting('trem.vitrine', true), '') = '1';  -- o leilão da vitrine (152) liga isso
  v_vit_novo boolean := exists (select 1 from ligas where vitrine = new.clube_id);
begin
  if new.clube_id is distinct from old.clube_id
     and ((exists (select 1 from clubes where id = new.clube_id and grupo = 'X') and not (v_leilao and v_vit_novo))  -- entrar no guardado (ou na vitrine fora do agente)
          or (exists (select 1 from ligas where vitrine = old.clube_id) and not v_leilao)) then                       -- sair da vitrine fora do leilão
    raise exception 'Clube guardado: não recebe jogadores até voltar a uma competição.';
  end if;
  return new;
end $$;

-- confere: deve dar true
select exists (select 1 from pg_proc where proname = 'guardado_congelado' and prosrc like '%sair da vitrine%') as guardado_vende;
