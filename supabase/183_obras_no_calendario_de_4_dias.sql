-- Trem Soccer · 183: prazos das obras no calendário de 4 dias por semana (virada T0→T1, 27/11/2026).
-- Como usar: no painel do Supabase, abrir SQL Editor, colar este arquivo inteiro e clicar em Run. Pode ser executado mais de uma vez.
-- Precisa do 169 já executado. Depois: publicar o site (a tela mostra os mesmos prazos). Não precisa republicar função.
--
-- A temporada passa de 28 datas em 28 dias para 28 datas em ~48 dias (dom, seg, qua e sex). As obras correm em dias (167), então, para
-- ocuparem a mesma fração da temporada, os prazos crescem 48/28 ≈ 1,7: 1, 3, 6, 10, 15, 21, 30, 42 → 2, 5, 10, 17, 26, 36, 51, 72.
-- A reforma segue em metade. Obras em andamento não mudam. Mesmos números em src/estadio.js e jogo.html (PRAZO).

create or replace function public.prazo_da_obra(p_nivel int) returns int language sql immutable as $$
  select (array[2, 5, 10, 17, 26, 36, 51, 72])[p_nivel]
$$;

-- confere: deve dar true
select (select array_agg(public.prazo_da_obra(n) order by n) from generate_series(1, 8) n) = array[2, 5, 10, 17, 26, 36, 51, 72] as prazos_novos;
