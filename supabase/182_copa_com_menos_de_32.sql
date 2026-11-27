-- Trem Soccer · Copa do Brasil com menos de 32 clubes (virada T0→T1, 27/11/2026: 28 clubes do Brasil em atividade, a B com 2 grupos).
-- Como usar: no painel do Supabase, abrir SQL Editor, colar este arquivo inteiro e clicar em Run. Pode ser executado mais de uma vez.
-- Precisa do 103 já executado. Depois: publicar o site (o admin gera a copa nova no calendário da temporada).
--
-- O que muda: com menos de 32 clubes, não há preliminar; a copa começa na fase de 32 só com os de pior campanha, e os melhores
-- (32 − n) entram direto nas oitavas, como os da Libertadores na Copa do Brasil de verdade. O admin grava copa.entra = 3 (a fase em que os
-- diretos entram), copa.diretos com eles e copa.chave32 com as 16 vagas das oitavas (-k = vencedor do jogo k da fase de 32; positivo = direto).
-- Sem copa.entra, vale 2 (fase de 32), e tudo funciona como no 103.

create or replace function public.copa_sortear(p_liga bigint) returns int
language plpgsql security definer set search_path = public as $$
declare
  v_copa jsonb; v_fase int; v_fixa boolean; v_ids bigint[]; v_data jsonb; n int := 0; i int; a bigint; b bigint; na int; nb int; v_ent int;
begin
  select copa into v_copa from ligas where id = p_liga for update;
  if v_copa is null then return 0; end if;
  v_ent := coalesce((v_copa->>'entra')::int, 2) - 1; -- fase de onde saem os que se juntam aos diretos (1 = preliminar)
  select max(copa_fase) into v_fase from partidas where liga_id = p_liga and fase = 'copa';
  if v_fase is null or v_fase >= 6 then return 0; end if;
  if exists (select 1 from partidas where liga_id = p_liga and fase = 'copa' and copa_fase = v_fase and (not processada or fim > now())) then return 0; end if;
  if exists (select 1 from partidas p left join resultados r on r.partida_id = p.id
             where p.liga_id = p_liga and p.fase = 'copa' and p.copa_fase = v_fase and (r.partida_id is null or r.efeitos is not null)) then return 0; end if;
  v_fixa := not exists (select 1 from partidas where liga_id = p_liga and fase = 'copa' and copa_fase = v_fase and chave is null);
  v_data := v_copa->'datas'->v_fase; -- índice começa em zero: a posição v_fase é a da fase seguinte
  if v_data is null then return 0; end if;
  -- ordem: na fase em que os diretos entram, a posição de cada vaga em copa.chave32 (-k = vencedor do jogo k; positivo = clube direto);
  -- depois, a posição do jogo de onde veio. Sem chave, a ordem é nula e vale o sorteio.
  select array_agg(x.id order by x.ordem nulls last, random()) into v_ids from (
    select coalesce(p.vencedor, nullif(r.relatorio->>'vencedor', '')::bigint, case when r.gols_fora > r.gols_casa then p.fora else p.casa end) as id,
        case when v_fase = v_ent then (select c.o from jsonb_array_elements_text(v_copa->'chave32') with ordinality c(v, o) where c.v::bigint = -p.chave) else p.chave::bigint end as ordem
      from partidas p join resultados r on r.partida_id = p.id
      where p.liga_id = p_liga and p.fase = 'copa' and p.copa_fase = v_fase
    union all
    select (e.value)::bigint, (select c.o from jsonb_array_elements_text(v_copa->'chave32') with ordinality c(v, o) where c.v::bigint = (e.value)::bigint)
      from jsonb_array_elements_text(v_copa->'diretos') e where v_fase = v_ent
  ) x;
  if v_ids is null or array_length(v_ids, 1) < 2 then return 0; end if;
  i := 1;
  while i + 1 <= array_length(v_ids, 1) loop
    a := v_ids[i]; b := v_ids[i + 1];
    select estadio_nivel into na from clubes where id = a;
    select estadio_nivel into nb from clubes where id = b;
    if coalesce(nb, 1) > coalesce(na, 1) then a := v_ids[i + 1]; b := v_ids[i]; end if; -- joga no estádio maior; iguais, vale a ordem do sorteio
    insert into partidas (liga_id, grupo, rodada, fase, copa_fase, casa, fora, inicio, fim, chave)
      values (p_liga, 'COPA', 100 + v_fase + 1, 'copa', v_fase + 1, a, b, (v_data->>'inicio')::timestamptz, (v_data->>'fim')::timestamptz, case when v_fixa then (i + 1) / 2 end);
    n := n + 1; i := i + 2;
  end loop;
  return n;
end $$; -- create or replace mantém as permissões do 49 (só service_role)

-- confere: deve dar true
select exists (select 1 from pg_proc where proname = 'copa_sortear' and prosrc like '%v_ent%') as copa_sortear_novo;
