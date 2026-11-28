-- Trem Soccer · 193: Copa da T1, os 4 diretos separados na chave (dono, 28/11/2026). Só dados, uma vez.
-- Como usar: no painel do Supabase, abrir SQL Editor, colar este arquivo inteiro e clicar em Run. Pode ser executado mais de uma vez.
-- Depois: nada (o site lê a chave da liga).
--
-- O sorteio pôs Colorado x Amnésia (dois das 4 melhores campanhas, diretos nas oitavas) já se enfrentando nas oitavas. O admin.html agora
-- espalha os diretos um por quarto da chave; aqui a chave da T1 é corrigida com duas trocas de vaga, sem mexer nos 12 jogos da primeira fase:
--   Amnésia (4) troca com o vencedor de bnetto x Balta (-5); Colorado (15) troca com o vencedor de Niterói x Moços (-9).
-- Trava: só muda se as oitavas ainda não existem e a chave ainda é a do sorteio.

update ligas set copa = jsonb_set(copa, '{chave32}', '[29,-11,-6,-1,4,-7,-4,-3,48,-8,-9,-5,15,-10,-2,-12]'::jsonb)
  where copa->'chave32' = '[29,-11,-6,-1,-5,-7,-4,-3,48,-8,15,4,-9,-10,-2,-12]'::jsonb
    and not exists (select 1 from partidas p where p.liga_id = ligas.id and p.fase = 'copa' and p.copa_fase = 3);

-- confere: deve mostrar a chave nova
select copa->'chave32' as chave from ligas order by id desc limit 1;
