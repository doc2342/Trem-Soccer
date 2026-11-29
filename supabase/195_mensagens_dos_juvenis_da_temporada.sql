-- Trem Soccer · mensagens dos juvenis que chegaram antes da caixa de entrada (dono, 29/11/2026).
-- Como usar: no painel do Supabase, abrir SQL Editor, colar este arquivo inteiro e clicar em Run.
-- Precisa do 194. Não precisa republicar função nem publicar o site. Pode ser executado mais de uma vez: não duplica.
--
-- A virada desta temporada aconteceu antes do 194, então quem subiu da base não ganhou mensagem.
-- Cria, para cada clube com dirigente, a mensagem "Jovens da base" de cada origem (virada / peneira) da temporada atual da liga,
-- com os jovens anotados em revelados. Se o clube já tem essa mensagem, fica como está.

insert into public.mensagens (clube_id, dono, tipo, chave, assunto, dados, criada_em)
select r.clube_id, c.dono, 'base', 'base:' || r.temporada || ':' || coalesce(r.origem, '-'),
  case r.origem when 'virada' then 'Jovens da base: subiram na virada' when 'peneira' then 'Jovens da base: chegaram na peneira' else 'Jovens da base' end
    || ' (T' || r.temporada || ')',
  jsonb_build_object('temporada', r.temporada, 'origem', r.origem,
    'itens', jsonb_agg(jsonb_build_object('id', r.jogador_id, 'nome', r.nome, 'pos', r.pos, 'idade', r.idade, 'at', to_jsonb(r.at)) order by r.id)),
  now()
from public.revelados r
join public.clubes c on c.id = r.clube_id and c.dono is not null
join public.ligas l on l.id = r.liga_id
where r.temporada = l.temporada
group by r.clube_id, c.dono, r.temporada, r.origem
on conflict (clube_id, chave) do nothing;
