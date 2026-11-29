-- Trem Soccer · 197: o botão Anular do admin passa a funcionar com a vitrine do agente.
-- Como usar: no painel do Supabase, abrir SQL Editor, colar este arquivo inteiro e clicar em Run. Pode ser executado mais de uma vez.
-- O anular_transferencia (26) é anterior à vitrine (152): a vitrine é um clube guardado (grupo 'X') e a trava guardado_congelado só
-- deixa o jogador entrar ou sair dela com a chave trem.vitrine, que o anular não ligava ("Clube guardado: fora do mercado…").
-- Agora, quando a vitrine é uma das pontas, o dinheiro sai ou volta do fundo da liga (é ele quem paga e recebe por ela), não do caixa do clube:
-- - venda à vitrine anulada: o jogador volta ao clube, o clube devolve o que recebeu, o fundo recebe de volta e os lances nele caem;
-- - compra na vitrine anulada: o jogador volta ao leilão (lance mínimo = o valor pago), o comprador recebe de volta e o fundo devolve.

create or replace function public.anular_transferencia(p_id bigint) returns text
language plpgsql security definer set search_path = public as $$
declare
  v_t transferencias%rowtype;
  v_j jogadores%rowtype;
  v_temp int;
  v_vitrine bigint;
begin
  if not public.eh_admin() then raise exception 'Só o administrador anula transferências.'; end if;
  select * into v_t from transferencias where id = p_id for update;
  if v_t.id is null then raise exception 'Transferência não encontrada.'; end if;
  if v_t.de_clube is null or v_t.para_clube is null then raise exception 'Essa transferência não tem clube de origem para onde voltar.'; end if;
  select * into v_j from jogadores where id = v_t.jogador_id for update;
  if v_j.id is null or v_j.clube_id is distinct from v_t.para_clube then raise exception 'O jogador não está mais no clube que o comprou: não dá para anular.'; end if;
  select temporada, vitrine into v_temp, v_vitrine from ligas where id = v_t.liga_id;

  -- dinheiro: a vitrine não tem caixa; quem paga e recebe por ela é o fundo
  if v_t.para_clube = v_vitrine then
    perform set_config('trem.fundo', 'anulacao', true);
    update ligas set fundo_taca = coalesce(fundo_taca, 0) + v_t.valor where id = v_t.liga_id;
    perform set_config('trem.fundo', '', true);
  else
    update financas set caixa = caixa + v_t.valor where clube_id = v_t.para_clube;
    insert into lancamentos (clube_id, temporada, rodada, tipo, valor, descricao) values
      (v_t.para_clube, v_temp, null, 'anulacao', v_t.valor, 'Transferência anulada: ' || v_t.jogador || ' (valor devolvido)');
  end if;
  if v_t.de_clube = v_vitrine then
    perform set_config('trem.fundo', 'anulacao', true);
    update ligas set fundo_taca = coalesce(fundo_taca, 0) - v_t.valor where id = v_t.liga_id;
    perform set_config('trem.fundo', '', true);
  else
    update financas set caixa = caixa - (v_t.valor - v_t.taxa) where clube_id = v_t.de_clube;
    insert into lancamentos (clube_id, temporada, rodada, tipo, valor, descricao) values
      (v_t.de_clube, v_temp, null, 'anulacao', -(v_t.valor - v_t.taxa), 'Transferência anulada: ' || v_t.jogador || ' (valor devolvido)');
  end if;
  -- a taxa que já tinha ido para o fundo sai da parte guardada para a segunda taça
  if v_t.taxa > 0 and v_t.taxa_distribuida then update ligas set fundo_taca = fundo_taca - v_t.taxa where id = v_t.liga_id; end if;

  perform set_config('trem.vitrine', '1', true); -- libera a trava do clube guardado quando a vitrine é uma das pontas
  update jogadores set clube_id = v_t.de_clube,
    salario = coalesce(v_t.salario_antes, salario), contrato_ate = coalesce(v_t.contrato_antes, contrato_ate),
    protegido_ate = case when v_t.salario_antes is not null then v_t.protegido_ate_antes else protegido_ate end,
    chegou_temporada = null, chegou_janela = null,
    vitrine_minimo = case when v_t.de_clube = v_vitrine then v_t.valor end,
    vitrine_dono = case when v_t.de_clube = v_vitrine then vitrine_dono end,
    livre_ate = null, livre_inicio = null
    where id = v_j.id;
  perform set_config('trem.vitrine', '', true);
  -- a volta não conta como chegada: sem isto, o gatilho de troca de clube marcaria o jogador como recém-chegado
  update jogadores set chegou_temporada = null, chegou_janela = null where id = v_j.id;
  if v_t.para_clube = v_vitrine then delete from ofertas_livres where jogador_id = v_j.id; end if; -- o leilão dele na vitrine acaba
  -- a proposta que deu origem ao negócio deixa de aparecer como aceita
  update propostas set estado = 'anulada', motivo = 'Negócio anulado pelo administrador.', atualizada_em = now()
    where jogador_id = v_t.jogador_id and comprador = v_t.para_clube and vendedor = v_t.de_clube and estado = 'aceita';
  delete from transferencias where id = p_id;
  return 'Transferência de ' || v_t.jogador || ' anulada.';
end $$;
revoke execute on function public.anular_transferencia(bigint) from public, anon;
grant execute on function public.anular_transferencia(bigint) to authenticated;

-- Piso na compra pela lista (171): a vitrine só compra se o preço pedido for de pelo menos 1× o salário de mercado.
-- Sem isto, um preço digitado errado (1 em vez de 1.000) virava venda na hora, sem volta. O teto continua 2,5×.
do $$
declare d text;
begin
  select pg_get_functiondef('public.vitrine_compra_listados(bigint)'::regprocedure) into d;
  if d not like '%j.preco_pedido >= coalesce(j.salario_mercado, j.salario)%' then
    d := replace(d, 'and j.preco_pedido <= floor(2.5 * coalesce(j.salario_mercado, j.salario))',
      'and j.preco_pedido <= floor(2.5 * coalesce(j.salario_mercado, j.salario))
       and j.preco_pedido >= coalesce(j.salario_mercado, j.salario) -- 197: piso contra preço digitado errado');
    if d not like '%j.preco_pedido >= coalesce(j.salario_mercado, j.salario)%' then
      raise exception 'vitrine_compra_listados: trecho do teto não encontrado; nada foi trocado.'; end if;
    execute d;
  end if;
end $$;

-- conferência: as duas colunas devem vir true
select pg_get_functiondef('public.anular_transferencia(bigint)'::regprocedure) like '%trem.vitrine%' anular_ok,
       pg_get_functiondef('public.vitrine_compra_listados(bigint)'::regprocedure) like '%197: piso%' piso_ok;
