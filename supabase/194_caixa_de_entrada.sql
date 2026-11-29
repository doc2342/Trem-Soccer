-- Trem Soccer · caixa de entrada (como a do Dugout) e quadro de Novidades do administrador (dono, 29/11/2026).
-- Como usar: no painel do Supabase, abrir SQL Editor, colar este arquivo inteiro e clicar em Run. Pode ser executado mais de uma vez.
-- Precisa do 64 (revelados), do 100 (meu_clube) e do 172 (aplicar_treino). Depois: publicar o site. Não precisa republicar função.
--
-- Mensagens chegam sozinhas, geradas aqui no banco:
--   base      jovens que a base revelou (uma mensagem por temporada e origem: virada / peneira)
--   transf    jogador que chegou ou saiu do clube
--   proposta  proposta recebida, contraproposta, recusa, cancelamento
--   financas  receitas e despesas da rodada (uma mensagem por rodada)
--   treino    quem mudou de atributos no treino do dia (uma mensagem por dia)
--   dirigente mensagem de um dirigente para outro (enviar_mensagem)
-- Só clubes com dirigente recebem. A mensagem é da pessoa (coluna dono), não do clube: quem assume uma vaga não lê a caixa do anterior.
-- As automáticas guardam os dados em "dados" e a tela monta o texto; as de dirigente têm o texto em "corpo".
-- Gerar mensagem nunca derruba a ação do jogo: qualquer erro aqui é engolido.

create table if not exists public.mensagens (
  id bigint generated always as identity primary key,
  clube_id bigint not null references public.clubes on delete cascade, -- destinatário
  dono uuid,                        -- quem era o dirigente do destinatário quando chegou
  de_clube bigint references public.clubes on delete set null,          -- remetente (só nas de dirigente)
  de_dono uuid,
  tipo text not null,
  chave text,                       -- junta várias linhas na mesma mensagem (base, finanças, treino)
  assunto text not null,
  corpo text,
  dados jsonb,
  lida boolean not null default false,
  apagada boolean not null default false,     -- o destinatário apagou
  apagada_de boolean not null default false,  -- o remetente apagou da caixa de enviadas
  criada_em timestamptz not null default now()
);
create unique index if not exists mensagens_chave on public.mensagens (clube_id, chave);
create index if not exists mensagens_dono on public.mensagens (dono, id desc);
create index if not exists mensagens_de_dono on public.mensagens (de_dono, id desc) where de_dono is not null;
alter table public.mensagens enable row level security;
drop policy if exists mensagens_ler on public.mensagens;
create policy mensagens_ler on public.mensagens for select to authenticated using (dono = auth.uid() or de_dono = auth.uid());
revoke insert, update, delete on public.mensagens from anon, authenticated;
grant select on public.mensagens to authenticated;

-- Uso interno. p_item vira um item a mais em dados.itens da mensagem com essa chave (cria a mensagem se não houver).
create or replace function public.juntar_mensagem(p_clube bigint, p_tipo text, p_chave text, p_assunto text, p_itens jsonb, p_extra jsonb default '{}')
returns void language plpgsql security definer set search_path = public as $$
declare v_dono uuid;
begin
  select dono into v_dono from clubes where id = p_clube;
  if v_dono is null then return; end if;
  insert into mensagens (clube_id, dono, tipo, chave, assunto, dados)
    values (p_clube, v_dono, p_tipo, p_chave, p_assunto, coalesce(p_extra, '{}') || jsonb_build_object('itens', p_itens))
  on conflict (clube_id, chave) do update
    set dados = mensagens.dados || coalesce(p_extra, '{}') || jsonb_build_object('itens', coalesce(mensagens.dados->'itens', '[]') || p_itens),
        assunto = excluded.assunto, lida = false, apagada = false;
exception when others then null;
end $$;

-- Uso interno: uma mensagem avulsa.
create or replace function public.mandar_mensagem(p_clube bigint, p_tipo text, p_assunto text, p_dados jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare v_dono uuid;
begin
  select dono into v_dono from clubes where id = p_clube;
  if v_dono is null then return; end if;
  insert into mensagens (clube_id, dono, tipo, assunto, dados) values (p_clube, v_dono, p_tipo, p_assunto, p_dados);
exception when others then null;
end $$;
revoke execute on function public.juntar_mensagem(bigint, text, text, text, jsonb, jsonb) from public, anon, authenticated;
revoke execute on function public.mandar_mensagem(bigint, text, text, jsonb) from public, anon, authenticated;

-- base: cada jovem anotado em revelados entra na mensagem da temporada/origem
create or replace function public.mensagem_da_base() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform juntar_mensagem(new.clube_id, 'base', 'base:' || new.temporada || ':' || coalesce(new.origem, '-'),
    case new.origem when 'virada' then 'Jovens da base: subiram na virada' when 'peneira' then 'Jovens da base: chegaram na peneira' else 'Jovens da base' end
      || ' (T' || new.temporada || ')',
    jsonb_build_array(jsonb_build_object('id', new.jogador_id, 'nome', new.nome, 'pos', new.pos, 'idade', new.idade, 'at', to_jsonb(new.at))),
    jsonb_build_object('temporada', new.temporada, 'origem', new.origem));
  return new;
exception when others then return new;
end $$;
drop trigger if exists mensagem_da_base on public.revelados;
create trigger mensagem_da_base after insert on public.revelados for each row execute function public.mensagem_da_base();

-- transferências: avisa quem recebeu e quem perdeu o jogador
create or replace function public.mensagem_da_transferencia() returns trigger
language plpgsql security definer set search_path = public as $$
declare d jsonb := jsonb_build_object('jogador_id', new.jogador_id, 'jogador', new.jogador, 'pos', new.pos, 'tipo', new.tipo,
  'de', new.de_clube, 'para', new.para_clube, 'valor', new.valor, 'temporada', new.temporada);
begin
  if new.para_clube is not null then perform mandar_mensagem(new.para_clube, 'transf', 'Contratação: ' || new.jogador, d || '{"lado":"chegou"}'); end if;
  if new.de_clube is not null then perform mandar_mensagem(new.de_clube, 'transf',
    case when new.para_clube is null then 'Dispensa: ' else 'Venda: ' end || new.jogador, d || '{"lado":"saiu"}'); end if;
  return new;
exception when others then return new;
end $$;
drop trigger if exists mensagem_da_transferencia on public.transferencias;
create trigger mensagem_da_transferencia after insert on public.transferencias for each row execute function public.mensagem_da_transferencia();

-- propostas: nova (para o vendedor) e cada mudança de estado (aceita já vira mensagem de transferência)
create or replace function public.mensagem_da_proposta() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_nome text; d jsonb;
begin
  if tg_op = 'UPDATE' and new.estado is not distinct from old.estado then return new; end if;
  select nome into v_nome from jogadores where id = new.jogador_id;
  d := jsonb_build_object('proposta', new.id, 'jogador_id', new.jogador_id, 'jogador', v_nome, 'comprador', new.comprador, 'vendedor', new.vendedor,
    'valor', new.valor, 'salario', new.salario, 'temporadas', new.temporadas, 'contra_valor', new.contra_valor, 'estado', new.estado, 'motivo', new.motivo);
  if tg_op = 'INSERT' then
    perform mandar_mensagem(new.vendedor, 'proposta', 'Proposta por ' || coalesce(v_nome, 'um jogador'), d);
  elsif new.estado = 'contra' then
    perform mandar_mensagem(new.comprador, 'proposta', 'Contraproposta por ' || coalesce(v_nome, 'um jogador'), d);
  elsif new.estado = 'cancelada' then
    perform mandar_mensagem(new.vendedor, 'proposta', 'Proposta retirada: ' || coalesce(v_nome, 'um jogador'), d);
  elsif new.estado not in ('aceita', 'pendente') then
    perform mandar_mensagem(new.comprador, 'proposta', 'Proposta ' || new.estado || ': ' || coalesce(v_nome, 'um jogador'), d);
  end if;
  return new;
exception when others then return new;
end $$;
drop trigger if exists mensagem_da_proposta on public.propostas;
create trigger mensagem_da_proposta after insert or update of estado on public.propostas for each row execute function public.mensagem_da_proposta();

-- finanças: cada lançamento entra no relatório da rodada (sem rodada: no do dia)
create or replace function public.mensagem_do_lancamento() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_dia text := to_char(now() at time zone 'America/Sao_Paulo', 'YYYY-MM-DD');
begin
  if coalesce(new.valor, 0) = 0 then return new; end if;
  perform juntar_mensagem(new.clube_id, 'financas', 'fin:' || new.temporada || ':' || coalesce('r' || new.rodada, v_dia),
    'Relatório financeiro' || coalesce(' · rodada ' || new.rodada, ' · ' || to_char(now() at time zone 'America/Sao_Paulo', 'DD/MM')),
    jsonb_build_array(jsonb_build_object('tipo', new.tipo, 'valor', new.valor, 'descricao', new.descricao)),
    jsonb_build_object('temporada', new.temporada, 'rodada', new.rodada));
  return new;
exception when others then return new;
end $$;
drop trigger if exists mensagem_do_lancamento on public.lancamentos;
create trigger mensagem_do_lancamento after insert on public.lancamentos for each row execute function public.mensagem_do_lancamento();

-- treino: igual ao 172, e antes de gravar anota quem mudou (atributos de antes e de depois; a tela calcula a nota)
create or replace function public.aplicar_treino(p_lista jsonb) returns int
language plpgsql security definer set search_path = public as $$
declare n int; r record; v_dia text := to_char(now() at time zone 'America/Sao_Paulo', 'YYYY-MM-DD');
begin
  begin
    for r in select j.clube_id, jsonb_agg(jsonb_build_object('id', j.id, 'nome', j.nome, 'pos', j.pos, 'antes', to_jsonb(j.at), 'depois', x.at)) itens
        from jsonb_to_recordset(coalesce(p_lista, '[]'::jsonb)) as x(id bigint, at jsonb)
        join jogadores j on j.id = x.id join clubes c on c.id = j.clube_id and c.dono is not null
        where jsonb_array_length(x.at) in (22, 25) and to_jsonb(j.at) is distinct from (select jsonb_agg((v)::int order by o) from jsonb_array_elements_text(x.at) with ordinality as t(v, o))
        group by j.clube_id loop
      perform juntar_mensagem(r.clube_id, 'treino', 'treino:' || v_dia, 'Relatório de treinamento · ' || to_char(now() at time zone 'America/Sao_Paulo', 'DD/MM'), r.itens);
    end loop;
  exception when others then null;
  end;
  update jogadores j set
      at = (select array_agg(v::smallint order by o) from jsonb_array_elements_text(x.at) with ordinality as t(v, o)),
      treino_pts = (select array_agg(v::smallint order by o) from jsonb_array_elements_text(x.pts) with ordinality as t(v, o)),
      fam = case when x.fam is not null and x.aprende is not null and j.aprende->>'pos' = x.aprende->>'pos' then x.fam else j.fam end,
      aprende = case when x.aprende is not null and j.aprende->>'pos' = x.aprende->>'pos' then x.aprende else j.aprende end
    from jsonb_to_recordset(coalesce(p_lista, '[]'::jsonb)) as x(id bigint, at jsonb, pts jsonb, fam jsonb, aprende jsonb)
    where j.id = x.id and jsonb_array_length(x.at) in (22, 25) and jsonb_array_length(x.pts) = jsonb_array_length(x.at);
  get diagnostics n = row_count;
  update jogadores_ocultos o set no_teto = x.teto
    from jsonb_to_recordset(coalesce(p_lista, '[]'::jsonb)) as x(id bigint, teto boolean)
    where o.jogador_id = x.id and x.teto is not null and o.no_teto is distinct from x.teto;
  return n;
end $$;
revoke execute on function public.aplicar_treino(jsonb) from public, anon, authenticated;
grant execute on function public.aplicar_treino(jsonb) to service_role;

-- Dirigente escreve para outro dirigente da mesma liga. Até 40 por dia; assunto até 80 letras, texto até 2000.
create or replace function public.enviar_mensagem(p_para bigint, p_assunto text, p_corpo text) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_de clubes%rowtype; v_para clubes%rowtype; v_assunto text := btrim(coalesce(p_assunto, '')); v_corpo text := btrim(coalesce(p_corpo, '')); v_id bigint;
begin
  select * into v_de from clubes where id = public.meu_clube();
  if v_de.id is null then raise exception 'Você não tem clube.'; end if;
  select * into v_para from clubes where id = p_para;
  if v_para.id is null or v_para.dono is null then raise exception 'Esse clube não tem dirigente.'; end if;
  if v_para.liga_id <> v_de.liga_id then raise exception 'Esse clube é de outra liga.'; end if;
  if v_para.dono = v_de.dono then raise exception 'Esse clube também é seu.'; end if;
  if v_assunto = '' or v_corpo = '' then raise exception 'Escreva o assunto e a mensagem.'; end if;
  if length(v_assunto) > 80 then raise exception 'Assunto muito longo (até 80 letras).'; end if;
  if length(v_corpo) > 2000 then raise exception 'Mensagem muito longa (até 2000 letras).'; end if;
  if (select count(*) from mensagens where de_dono = v_de.dono and criada_em > now() - interval '1 day') >= 40 then
    raise exception 'Limite de 40 mensagens por dia. Tente amanhã.'; end if;
  insert into mensagens (clube_id, dono, de_clube, de_dono, tipo, assunto, corpo)
    values (v_para.id, v_para.dono, v_de.id, v_de.dono, 'dirigente', v_assunto, v_corpo) returning id into v_id;
  return v_id;
end $$;
revoke execute on function public.enviar_mensagem(bigint, text, text) from public, anon;
grant execute on function public.enviar_mensagem(bigint, text, text) to authenticated;

-- marcar como lida e apagar: só as próprias (apagar some da caixa de quem apagou; a outra ponta continua vendo)
create or replace function public.marcar_mensagens_lidas(p_ids bigint[]) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update mensagens set lida = true where id = any(p_ids) and dono = auth.uid() and not lida;
  get diagnostics n = row_count; return n;
end $$;
create or replace function public.apagar_mensagens(p_ids bigint[]) returns int
language plpgsql security definer set search_path = public as $$
declare n int; m int;
begin
  update mensagens set apagada = true, lida = true where id = any(p_ids) and dono = auth.uid();
  get diagnostics n = row_count;
  update mensagens set apagada_de = true where id = any(p_ids) and de_dono = auth.uid();
  get diagnostics m = row_count;
  delete from mensagens where id = any(p_ids) and apagada and (de_dono is null or apagada_de);
  return n + m;
end $$;
revoke execute on function public.marcar_mensagens_lidas(bigint[]) from public, anon;
revoke execute on function public.apagar_mensagens(bigint[]) from public, anon;
grant execute on function public.marcar_mensagens_lidas(bigint[]) to authenticated;
grant execute on function public.apagar_mensagens(bigint[]) to authenticated;

-- Novidades: o administrador escreve (título e texto) e todo mundo lê no quadro da Central
create table if not exists public.novidades (
  id bigint generated always as identity primary key,
  titulo text not null check (length(titulo) between 1 and 120),
  corpo text not null check (length(corpo) between 1 and 8000),
  criada_em timestamptz not null default now()
);
alter table public.novidades enable row level security;
drop policy if exists novidades_ler on public.novidades;
create policy novidades_ler on public.novidades for select using (true);
drop policy if exists novidades_admin on public.novidades;
create policy novidades_admin on public.novidades for all to authenticated using (public.eh_admin()) with check (public.eh_admin());
grant select on public.novidades to anon, authenticated;
grant insert, update, delete on public.novidades to authenticated;
