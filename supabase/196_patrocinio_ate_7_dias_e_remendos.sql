-- Trem Soccer · 196: prazo do patrocínio até 7 dias depois da 1ª rodada, e os remendos que o 167 e o 184 apagaram (29/11/2026).
-- Como usar: no painel do Supabase, abrir SQL Editor, colar este arquivo inteiro e clicar em Run. Pode ser executado mais de uma vez.
-- Precisa do 115, 122, 134 e 150 (as funções que os remendos chamam já existem). Depois: publicar o site. Não precisa republicar função.
--
-- 1. O 167 (obras em dias) recriou lancar_rodada a partir do texto do 132, e o 184 recriou definir_publico: os remendos do 114, 115,
--    122, 134 e 150 sumiram. Desde então a rodada pagava o patrocínio fixo (a escolha do dirigente nunca fechava nem pagava luvas),
--    dividia TV e salários por 22 rodadas em vez das do grupo, não cobrava a operação do jogo, não punha os sócios automáticos e dava
--    100% da TV e do patrocínio aos bots. Igual ao 134: só troca o que falta, e para com erro se não achar o trecho.
-- 2. A escolha do patrocínio fica aberta até 7 dias depois do início da 1ª rodada da liga (antes: até a 1ª rodada).
--    Trocar com o contrato já fechado recalcula meta, bônus e luvas na hora, e acerta as parcelas já pagas: no fim o clube recebe
--    exatamente as luvas do contrato novo.
-- 3. Quando o contrato fecha depois de rodadas pagas com o valor fixo (a 1ª da T1), a primeira parcela acerta a diferença.

do $$
declare d text; antigo text;
begin
  select pg_get_functiondef('public.lancar_rodada(bigint)'::regprocedure) into d;
  antigo := d;
  -- 115: patrocínio da escolha do clube
  if d not like '%patrocinio_semanal%' then
    d := replace(d, 'v_total := v_tv + v_pat - v_folha - v_manut;',
      'v_pat := coalesce(public.patrocinio_semanal(v_clube, v_l.temporada, v_l.rodadas_por_temporada), round(v_d.receita_patrocinio::numeric / v_l.rodadas_por_temporada));
      v_total := v_tv + v_pat - v_folha - v_manut;');
    d := replace(d, '''patrocinio'', v_pat, ''Patrocínio''', '''patrocinio'', v_pat, public.rotulo_patrocinio(v_clube, v_l.temporada)');
    if d not like '%rotulo_patrocinio%' then raise exception 'lancar_rodada: trecho do patrocínio não encontrado; nada foi trocado.'; end if;
  end if;
  -- 114: TV, patrocínio, salários e manutenção divididos pelas rodadas do grupo
  if d not like '%rodadas_do_grupo%' then
    d := replace(replace(d, 'coalesce(v_l.rodadas_por_temporada, 18)', 'public.rodadas_do_grupo(v_p.liga_id, v_p.grupo)'),
                 'v_l.rodadas_por_temporada', 'public.rodadas_do_grupo(v_p.liga_id, v_p.grupo)');
  end if;
  -- 122: operação do jogo
  if d not like '%custo_de_operacao%' then
    d := replace(d, 'v_comida int; v_gasto numeric;', 'v_comida int; v_gasto numeric; v_oper int; v_custo numeric;');
    d := replace(d, 'v_comida := round(v_publico * v_gasto / 1000.0);',
      'v_comida := round(v_publico * v_gasto / 1000.0);
  -- operação do jogo (segurança, staff e limpeza): por torcedor, pelo nível do estádio; na copa é dividida como a renda (122)
  v_custo := public.custo_de_operacao(v_c.estadio_nivel);
  v_oper := round(v_publico * v_custo / 1000.0);');
    d := replace(d, 'insert into financas (clube_id, caixa) values (v_clube, 5000 + v_total)',
      'v_parte := case when not v_copa then case when v_clube = v_p.casa then v_oper else 0 end
      when v_clube = v_p.casa then v_oper - v_oper / 2 else v_oper / 2 end;
    if v_parte > 0 then
      insert into lancamentos (clube_id, temporada, rodada, tipo, valor, descricao)
        values (v_clube, v_l.temporada, v_p.rodada, ''operacao'', -v_parte,
          ''Operação do jogo: segurança, staff e limpeza ('' || v_publico || '' torcedores, R$ '' || replace(to_char(v_custo, ''FM990.00''), ''.'', '','') || '' por cabeça'' || case when v_copa then '', metade para cada clube'' else '''' end || '')'');
      v_total := v_total - v_parte;
    end if;
    insert into financas (clube_id, caixa) values (v_clube, 5000 + v_total)');
    if d not like '%v_oper int%' or d not like '%v_custo := public.custo_de_operacao%' or d not like '%''operacao'', -v_parte%' then
      raise exception 'lancar_rodada: trecho da operação do jogo não encontrado; nada foi trocado.'; end if;
  end if;
  -- 134: sócios automáticos
  if d not like '%garantir_socios%' then
    d := replace(d, 'v_carne := case when v_liga and v_c.carne_temporada',
      'if v_liga then perform public.garantir_socios(v_p.casa); perform public.garantir_socios(v_p.fora); select * into v_c from clubes where id = v_p.casa; end if;
  v_carne := case when v_liga and v_c.carne_temporada');
    d := replace(d, 'v_avulsos := v_publico - v_carne;', 'v_publico := greatest(v_publico, v_carne); -- público já definido no apito, antes dos sócios (134)
  v_avulsos := v_publico - v_carne;');
    d := replace(d, '''Salários dos jogadores'');', '''Salários dos jogadores'');
      v_total := v_total + public.pagar_socios(v_clube, p_partida);');
    if d not like '%perform public.garantir_socios(v_p.fora)%' or d not like '%v_publico := greatest(v_publico, v_carne)%' or d not like '%public.pagar_socios(v_clube, p_partida)%' then
      raise exception 'lancar_rodada: trecho do sócio-torcedor não encontrado; nada foi trocado.'; end if;
  end if;
  -- 150: clube sem dono recebe metade da TV e do patrocínio
  if d not like '%v_rec numeric%' then
    d := replace(d, 'v_sede text; v_nome_sede text; v_pc numeric;', 'v_sede text; v_nome_sede text; v_pc numeric; v_rec numeric;');
    d := replace(d, 'v_total := v_tv + v_pat - v_folha - v_manut;',
      'v_rec := case when (select dono from clubes where id = v_clube) is null then 0.5 else 1 end; -- 150: clube sem dono recebe metade da TV e do patrocínio
      v_pat := round(v_pat * v_rec);
      v_total := round(v_tv * v_rec)::int + v_pat - v_folha - v_manut;');
    d := replace(d, '''tv'', v_tv, ''Cota de TV''', '''tv'', round(v_tv * v_rec)::int, ''Cota de TV''');
    if d not like '%v_rec numeric;%' or d not like '%round(v_tv * v_rec)::int + v_pat%' or d not like '%''tv'', round(v_tv * v_rec)::int%' then
      raise exception 'lancar_rodada: trecho da TV e do patrocínio (150) não encontrado; nada foi trocado.'; end if;
  end if;
  if d <> antigo then execute d; end if;

  -- definir_publico (público no apito): os sócios entram antes da conta (134)
  select pg_get_functiondef('public.definir_publico(bigint)'::regprocedure) into d;
  if d not like '%garantir_socios%' then
    antigo := d;
    d := replace(d, 'v_carne := case when v_p.fase = ''liga'' and v_c.carne_temporada',
      'if v_p.fase = ''liga'' then perform public.garantir_socios(v_p.casa); select * into v_c from clubes where id = v_p.casa; end if;
    v_carne := case when v_p.fase = ''liga'' and v_c.carne_temporada');
    if d = antigo then raise exception 'definir_publico: trecho do sócio-torcedor não encontrado; nada foi trocado.'; end if;
    execute d;
  end if;
end $$;

-- prazo da escolha: 7 dias depois do início da 1ª rodada da liga; sem calendário, null (aberto)
create or replace function public.prazo_patrocinio(p_liga bigint) returns timestamptz
language sql stable security definer set search_path = public as $$
  select min(inicio) + interval '7 days' from partidas where liga_id = p_liga and fase = 'liga'
$$;
grant execute on function public.prazo_patrocinio(bigint) to anon, authenticated;

-- o que já entrou de luvas nesta temporada: parcelas das rodadas (n) e o total, contando os acertos de troca
create or replace function public.luvas_pagas(p_clube bigint, p_temporada int, out n int, out total int)
language sql stable security definer set search_path = public as $$
  select count(*) filter (where rodada is not null)::int, coalesce(sum(valor), 0)::int from lancamentos
    where clube_id = p_clube and temporada = p_temporada and tipo = 'patrocinio' and (rodada is not null or descricao like 'Acerto das luvas%')
$$;
revoke execute on function public.luvas_pagas(bigint, int) from public, anon, authenticated;

-- igual ao 115; ao fechar o contrato depois de rodadas já pagas (com o valor fixo), a parcela acerta a diferença
create or replace function public.patrocinio_semanal(p_clube bigint, p_temporada int, p_rodadas int) returns int
language plpgsql security definer set search_path = public as $$
declare v_c clubes%rowtype; r patrocinios%rowtype; v_dist jsonb; v_prop jsonb; v_marca text; v_fid int; v_base int; v_acerto int := 0; v_n int; v_pago int;
begin
  select * into v_c from clubes where id = p_clube;
  if v_c.dono is null then return null; end if;
  select * into r from patrocinios where clube_id = p_clube and temporada = p_temporada;
  if r.clube_id is null then
    v_marca := coalesce((select marca from patrocinios where clube_id = p_clube and temporada < p_temporada order by temporada desc limit 1),
      case when v_c.divisao = 1 then 'grupo_trem' else 'gazeta_dugoutense' end);
    if v_c.divisao <> 1 and v_marca in ('grupo_trem', 'dobet', 'central_do_dobr') then v_marca := 'gazeta_dugoutense'; end if;
    v_fid := fidelidade_patrocinio(p_clube, p_temporada, v_marca);
    v_base := round(base_patrocinio(p_clube) * (1 + 0.05 * v_fid));
    insert into patrocinios (liga_id, temporada, clube_id, marca, proposta, fidelidade, base, luvas)
      values (v_c.liga_id, p_temporada, p_clube, v_marca, 'segura', v_fid, v_base, round(v_base * 0.75)) returning * into r;
  end if;
  if not r.travado then
    select distribuicao into v_dist from metas where clube_id = p_clube and temporada = p_temporada;
    if v_dist is not null then
      v_prop := calcular_proposta(v_dist, r.base, r.proposta);
      update patrocinios set meta = (v_prop ->> 'meta')::int, chance = (v_prop ->> 'chance')::numeric, bonus = (v_prop ->> 'bonus')::int,
        luvas = (v_prop ->> 'luvas')::int, travado = true where clube_id = p_clube and temporada = p_temporada returning * into r;
    else
      update patrocinios set luvas = r.base, bonus = 0, travado = true where clube_id = p_clube and temporada = p_temporada returning * into r;
    end if;
    select lp.n, lp.total into v_n, v_pago from luvas_pagas(p_clube, p_temporada) lp;
    v_acerto := round(r.luvas::numeric * v_n / p_rodadas) - v_pago; -- 196
  end if;
  return round(r.luvas::numeric / p_rodadas) + v_acerto;
end $$;
revoke execute on function public.patrocinio_semanal(bigint, int, int) from public, anon, authenticated;
grant execute on function public.patrocinio_semanal(bigint, int, int) to service_role;

-- o dirigente escolhe ou troca a marca e a proposta até o prazo
create or replace function public.escolher_patrocinio(p_marca text, p_proposta text) returns text
language plpgsql security definer set search_path = public as $$
declare v_c clubes%rowtype; v_l ligas%rowtype; v_fid int; v_base int; v_sh numeric; v_prazo timestamptz; v_fechado boolean; v_dist jsonb; v_prop jsonb;
  r patrocinios%rowtype; v_n int; v_pago int; v_dif int; v_rod int;
begin
  select * into v_c from clubes where id = public.meu_clube();
  if v_c.id is null then raise exception 'Você não tem clube.'; end if;
  select * into v_l from ligas where id = v_c.liga_id;
  if public.marca_nome(p_marca) is null then raise exception 'Marca desconhecida.'; end if;
  if p_proposta not in ('segura', 'mista', 'agressiva') then raise exception 'Proposta desconhecida.'; end if;
  if p_marca in ('grupo_trem', 'dobet', 'central_do_dobr') and v_c.divisao <> 1 then raise exception 'Essa marca só patrocina a Série A.'; end if;
  v_prazo := prazo_patrocinio(v_c.liga_id);
  if v_prazo is not null and now() >= v_prazo then
    raise exception 'O prazo do patrocínio acabou em %.', to_char(v_prazo at time zone 'America/Sao_Paulo', 'DD/MM "às" HH24:MI'); end if;
  v_fechado := coalesce((select travado from patrocinios where clube_id = v_c.id and temporada = v_l.temporada), false);
  v_fid := fidelidade_patrocinio(v_c.id, v_l.temporada, p_marca);
  v_base := round(base_patrocinio(v_c.id) * (1 + 0.05 * v_fid));
  select pp.luvas into v_sh from parametros_patrocinio(p_proposta) pp;
  insert into patrocinios (liga_id, temporada, clube_id, marca, proposta, fidelidade, base, luvas, bonus, meta, chance)
    values (v_c.liga_id, v_l.temporada, v_c.id, p_marca, p_proposta, v_fid, v_base, round(v_base * v_sh), null, null, null)
    on conflict (liga_id, temporada, clube_id) do update set marca = excluded.marca, proposta = excluded.proposta, fidelidade = excluded.fidelidade,
      base = excluded.base, luvas = excluded.luvas, bonus = null, meta = null, chance = null
    returning * into r;
  if v_fechado then
    -- contrato já fechado (as luvas já estão entrando): recalcula na hora e acerta as parcelas pagas pelas luvas novas
    select distribuicao into v_dist from metas where clube_id = v_c.id and temporada = v_l.temporada;
    if v_dist is not null then
      v_prop := calcular_proposta(v_dist, v_base, p_proposta);
      update patrocinios set meta = (v_prop ->> 'meta')::int, chance = (v_prop ->> 'chance')::numeric, bonus = (v_prop ->> 'bonus')::int,
        luvas = (v_prop ->> 'luvas')::int, travado = true where clube_id = v_c.id and temporada = v_l.temporada returning * into r;
    else
      update patrocinios set luvas = v_base, bonus = 0, travado = true where clube_id = v_c.id and temporada = v_l.temporada returning * into r;
    end if;
    v_rod := coalesce(public.rodadas_do_grupo(v_c.liga_id, v_c.grupo), v_l.rodadas_por_temporada);
    select lp.n, lp.total into v_n, v_pago from luvas_pagas(v_c.id, v_l.temporada) lp;
    v_dif := round(r.luvas::numeric * v_n / v_rod) - v_pago;
    if v_dif <> 0 then
      insert into lancamentos (clube_id, temporada, rodada, tipo, valor, descricao)
        values (v_c.id, v_l.temporada, null, 'patrocinio', v_dif, 'Acerto das luvas: troca para ' || marca_nome(p_marca) || ', proposta ' || p_proposta);
      update financas set caixa = caixa + v_dif where clube_id = v_c.id;
    end if;
  end if;
  return 'Patrocínio escolhido: ' || marca_nome(p_marca) || ', proposta ' || p_proposta || '.'
    || case when v_prazo is null then '' else ' Dá para trocar até ' || to_char(v_prazo at time zone 'America/Sao_Paulo', 'DD/MM "às" HH24:MI') || '.' end;
end $$;
revoke execute on function public.escolher_patrocinio(text, text) from public, anon;
grant execute on function public.escolher_patrocinio(text, text) to authenticated;

-- igual ao 115, com o prazo e se a escolha ainda está aberta
create or replace function public.propostas_patrocinio() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_c clubes%rowtype; v_l ligas%rowtype; v_row patrocinios%rowtype; v_dist jsonb; v_marca text; v_fid int; v_base int; v_out jsonb := '[]'; v_last int; pr text; x jsonb; v_sh numeric;
  v_prazo timestamptz;
begin
  select * into v_c from clubes where id = public.meu_clube();
  if v_c.id is null then return null; end if;
  select * into v_l from ligas where id = v_c.liga_id;
  select * into v_row from patrocinios where clube_id = v_c.id and temporada = v_l.temporada;
  select distribuicao into v_dist from metas where clube_id = v_c.id and temporada = v_l.temporada;
  v_marca := coalesce(v_row.marca, (select marca from patrocinios where clube_id = v_c.id order by temporada desc limit 1));
  v_fid := coalesce(v_row.fidelidade, case when v_marca is null then 0 else fidelidade_patrocinio(v_c.id, v_l.temporada, v_marca) end);
  v_base := coalesce(v_row.base, base_patrocinio(v_c.id));
  v_prazo := prazo_patrocinio(v_c.liga_id);
  foreach pr in array array['segura', 'mista', 'agressiva'] loop
    select pp.luvas into v_sh from parametros_patrocinio(pr) pp;
    x := jsonb_build_object('id', pr, 'luvas', round(v_base * v_sh));
    if v_dist is not null then
      x := x || calcular_proposta(v_dist, v_base, pr);
      if v_last = (x ->> 'meta')::int and v_row.proposta is distinct from pr then continue; end if;
      v_last := (x ->> 'meta')::int;
    end if;
    v_out := v_out || x;
  end loop;
  return jsonb_build_object('temporada', v_l.temporada, 'divisao', v_c.divisao, 'base', v_base, 'fidelidade', v_fid, 'marca', v_marca,
    'escolha', case when v_row.clube_id is null then null else to_jsonb(v_row) end, 'propostas', v_out,
    'prazo', v_prazo, 'aberto', v_prazo is null or now() < v_prazo);
end $$;
revoke execute on function public.propostas_patrocinio() from public, anon;
grant execute on function public.propostas_patrocinio() to authenticated;

-- conferência: tudo true
select p.proname, pg_get_functiondef(p.oid) like '%garantir_socios%' as socios,
  p.proname = 'definir_publico' or pg_get_functiondef(p.oid) like '%patrocinio_semanal%' as patrocinio,
  p.proname = 'definir_publico' or pg_get_functiondef(p.oid) like '%custo_de_operacao%' as operacao,
  p.proname = 'definir_publico' or pg_get_functiondef(p.oid) like '%rodadas_do_grupo%' as rodadas,
  p.proname = 'definir_publico' or pg_get_functiondef(p.oid) like '%v_rec numeric%' as bots_50
from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public' and p.proname in ('lancar_rodada', 'definir_publico');
