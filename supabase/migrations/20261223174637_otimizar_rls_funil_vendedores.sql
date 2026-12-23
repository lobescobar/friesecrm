-- Calcula a alçada uma única vez por consulta. A política anterior chamava uma
-- função que voltava a pesquisar orcamentos_historico para cada linha avaliada.

create schema if not exists private;

revoke all on schema private from public;
grant usage on schema private to authenticated;

create or replace function private.crm_orcamento_ids_na_alcada()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $function$
  select orcamento.id
  from public.profiles as perfil
  cross join public.orcamentos_historico as orcamento
  left join public.clientes as cliente
    on cliente.id = orcamento.cliente_id
  where perfil.id = (select auth.uid())
    and (
      coalesce(array_length(perfil.segmentos_permitidos, 1), 0) = 0
      or exists (
        select 1
        from unnest(perfil.segmentos_permitidos) as permitido(segmento)
        where
          case lower(trim(permitido.segmento))
            when 'corrugados' then 'corrugado'
            else lower(trim(permitido.segmento))
          end
          =
          case lower(trim(coalesce(
            nullif(cliente.segmento, ''),
            orcamento.ramo,
            ''
          )))
            when 'corrugados' then 'corrugado'
            else lower(trim(coalesce(
              nullif(cliente.segmento, ''),
              orcamento.ramo,
              ''
            )))
          end
      )
    )
    and (
      coalesce(array_length(perfil.estados_permitidos, 1), 0) = 0
      or exists (
        select 1
        from unnest(perfil.estados_permitidos) as permitido(estado)
        where upper(trim(permitido.estado))
          = upper(trim(coalesce(cliente.estado, '')))
      )
    );
$function$;

revoke all on function private.crm_orcamento_ids_na_alcada() from public;
revoke all on function private.crm_orcamento_ids_na_alcada() from anon;
grant execute on function private.crm_orcamento_ids_na_alcada()
  to authenticated, service_role;

drop policy if exists "orcamentos_select_alcada"
  on public.orcamentos_historico;

create policy "orcamentos_select_alcada"
on public.orcamentos_historico
for select
to authenticated
using (
  (select public.is_admin((select auth.uid())))
  or id in (select private.crm_orcamento_ids_na_alcada())
);
