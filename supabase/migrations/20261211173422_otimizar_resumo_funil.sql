-- Agrega os indicadores do funil no Postgres para evitar transferir milhares
-- de itens ao navegador. As funcoes usam SECURITY INVOKER para preservar RLS.

CREATE OR REPLACE FUNCTION public.crm_funil_opcoes_agregadas()
 RETURNS TABLE(areas text[], periodos integer[])
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  with linhas as (
    select
      nullif(trim(orcamento.ramo), '') as area,
      extract(year from orcamento.data_emissao)::integer as ano
    from public.orcamentos_historico as orcamento
    where orcamento.status = 'A'
    union all
    select
      nullif(trim(orcamento.ramo), '') as area,
      extract(year from orcamento.data_fechamento)::integer as ano
    from public.orcamentos_historico as orcamento
    where orcamento.status = 'B'
    union all
    select
      nullif(trim(orcamento.ramo), '') as area,
      extract(year from orcamento.data_cancelamento)::integer as ano
    from public.orcamentos_historico as orcamento
    where orcamento.status = 'C'
  )
  select
    coalesce(
      array_agg(distinct linhas.area order by linhas.area)
        filter (where linhas.area is not null),
      array[]::text[]
    ) as areas,
    coalesce(
      array_agg(distinct linhas.ano order by linhas.ano desc)
        filter (where linhas.ano is not null),
      array[]::integer[]
    ) as periodos
  from linhas;
$function$;

CREATE OR REPLACE FUNCTION public.crm_funil_resumo_agregado(p_area text DEFAULT NULL::text, p_periodos integer[] DEFAULT NULL::integer[], p_meses integer[] DEFAULT NULL::integer[], p_origem_importacao text DEFAULT NULL::text)
 RETURNS TABLE(status text, quantidade_orcamentos bigint, quantidade_itens bigint, quantidade_clientes bigint, valor_total numeric, ticket_medio numeric)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  with linhas_status as (
    select
      orcamento.cliente_id,
      orcamento.codigo_cliente_loja,
      coalesce(
        nullif(trim(orcamento.numero_orcamento), ''),
        nullif(split_part(coalesce(orcamento.numero_it_completo, ''), '-', 1), '')
      ) as numero_orcamento,
      orcamento.status,
      coalesce(orcamento.valor_total, 0) as valor_total,
      case orcamento.status
        when 'A' then orcamento.data_emissao
        when 'B' then orcamento.data_fechamento
        when 'C' then orcamento.data_cancelamento
      end as data_referencia
    from public.orcamentos_historico as orcamento
    where orcamento.status in ('A', 'B', 'C')
      and (p_area is null or orcamento.ramo = p_area)
      and (
        p_origem_importacao is null
        or orcamento.origem_importacao = p_origem_importacao
      )
  ),
  linhas_status_filtradas as (
    select *
    from linhas_status
    where
      (p_periodos is null or extract(year from data_referencia)::integer = any(p_periodos))
      and (p_meses is null or extract(month from data_referencia)::integer = any(p_meses))
  ),
  status_disponiveis as (
    select unnest(array['A', 'B', 'C']) as status
  ),
  resumo_status as (
    select
      disponivel.status,
      case
        when count(distinct concat_ws(
          '|',
          nullif(trim(filtrada.codigo_cliente_loja), ''),
          filtrada.numero_orcamento
        )) filter (
          where nullif(trim(filtrada.codigo_cliente_loja), '') is not null
            and filtrada.numero_orcamento is not null
        ) > 0
          then count(distinct concat_ws(
            '|',
            nullif(trim(filtrada.codigo_cliente_loja), ''),
            filtrada.numero_orcamento
          )) filter (
            where nullif(trim(filtrada.codigo_cliente_loja), '') is not null
              and filtrada.numero_orcamento is not null
          )
        else count(filtrada.status)
      end as quantidade_orcamentos,
      count(filtrada.status) as quantidade_itens,
      count(distinct filtrada.cliente_id) as quantidade_clientes,
      coalesce(sum(filtrada.valor_total), 0) as valor_total
    from status_disponiveis as disponivel
    left join linhas_status_filtradas as filtrada
      on filtrada.status = disponivel.status
    group by disponivel.status
  ),
  linhas_previstas as (
    select
      orcamento.cliente_id,
      orcamento.codigo_cliente_loja,
      coalesce(
        nullif(trim(orcamento.numero_orcamento), ''),
        nullif(split_part(coalesce(orcamento.numero_it_completo, ''), '-', 1), '')
      ) as numero_orcamento,
      coalesce(orcamento.valor_total, 0) as valor_total
    from public.orcamentos_historico as orcamento
    join public.orcamentos_previsoes_fechamento as previsao
      on previsao.codigo_cliente_loja = orcamento.codigo_cliente_loja
     and previsao.numero_orcamento = orcamento.numero_orcamento
    where orcamento.status = 'A'
      and (p_area is null or orcamento.ramo = p_area)
      and (
        p_origem_importacao is null
        or orcamento.origem_importacao = p_origem_importacao
      )
      and (
        p_periodos is null
        or extract(year from previsao.previsao_fechamento)::integer = any(p_periodos)
      )
      and (
        p_meses is null
        or extract(month from previsao.previsao_fechamento)::integer = any(p_meses)
      )
  ),
  resumo_previstos as (
    select
      case
        when count(distinct concat_ws(
          '|',
          nullif(trim(codigo_cliente_loja), ''),
          numero_orcamento
        )) filter (
          where nullif(trim(codigo_cliente_loja), '') is not null
            and numero_orcamento is not null
        ) > 0
          then count(distinct concat_ws(
            '|',
            nullif(trim(codigo_cliente_loja), ''),
            numero_orcamento
          )) filter (
            where nullif(trim(codigo_cliente_loja), '') is not null
              and numero_orcamento is not null
          )
        else count(*)
      end as quantidade_orcamentos,
      count(*) as quantidade_itens,
      count(distinct cliente_id) as quantidade_clientes,
      coalesce(sum(valor_total), 0) as valor_total
    from linhas_previstas
  ),
  linhas_total as (
    select
      orcamento.cliente_id,
      orcamento.codigo_cliente_loja,
      coalesce(
        nullif(trim(orcamento.numero_orcamento), ''),
        nullif(split_part(coalesce(orcamento.numero_it_completo, ''), '-', 1), '')
      ) as numero_orcamento,
      coalesce(orcamento.valor_total, 0) as valor_total
    from public.orcamentos_historico as orcamento
    where orcamento.status in ('A', 'B', 'C')
      and (p_area is null or orcamento.ramo = p_area)
      and (
        p_origem_importacao is null
        or orcamento.origem_importacao = p_origem_importacao
      )
      and (
        p_periodos is null
        or extract(year from orcamento.data_emissao)::integer = any(p_periodos)
      )
      and (
        p_meses is null
        or extract(month from orcamento.data_emissao)::integer = any(p_meses)
      )
  ),
  resumo_total as (
    select
      case
        when count(distinct concat_ws(
          '|',
          nullif(trim(codigo_cliente_loja), ''),
          numero_orcamento
        )) filter (
          where nullif(trim(codigo_cliente_loja), '') is not null
            and numero_orcamento is not null
        ) > 0
          then count(distinct concat_ws(
            '|',
            nullif(trim(codigo_cliente_loja), ''),
            numero_orcamento
          )) filter (
            where nullif(trim(codigo_cliente_loja), '') is not null
              and numero_orcamento is not null
          )
        else count(*)
      end as quantidade_orcamentos,
      count(*) as quantidade_itens,
      count(distinct cliente_id) as quantidade_clientes,
      coalesce(sum(valor_total), 0) as valor_total
    from linhas_total
  )
  select
    resumo.status,
    resumo.quantidade_orcamentos,
    resumo.quantidade_itens,
    resumo.quantidade_clientes,
    resumo.valor_total,
    case
      when resumo.quantidade_orcamentos > 0
        then resumo.valor_total / resumo.quantidade_orcamentos
      else 0
    end as ticket_medio
  from resumo_status as resumo
  union all
  select
    'P'::text,
    previstos.quantidade_orcamentos,
    previstos.quantidade_itens,
    previstos.quantidade_clientes,
    previstos.valor_total,
    case
      when previstos.quantidade_orcamentos > 0
        then previstos.valor_total / previstos.quantidade_orcamentos
      else 0
    end as ticket_medio
  from resumo_previstos as previstos
  union all
  select
    'T'::text,
    total.quantidade_orcamentos,
    total.quantidade_itens,
    total.quantidade_clientes,
    total.valor_total,
    case
      when total.quantidade_orcamentos > 0
        then total.valor_total / total.quantidade_orcamentos
      else 0
    end as ticket_medio
  from resumo_total as total;
$function$;

revoke all on function public.crm_funil_opcoes_agregadas() from public;
revoke all on function public.crm_funil_opcoes_agregadas() from anon;
grant execute on function public.crm_funil_opcoes_agregadas()
  to authenticated, service_role;

revoke all on function public.crm_funil_resumo_agregado(text, integer[], integer[], text)
  from public;
revoke all on function public.crm_funil_resumo_agregado(text, integer[], integer[], text)
  from anon;
grant execute on function public.crm_funil_resumo_agregado(text, integer[], integer[], text)
  to authenticated, service_role;

