-- Previsão mensal de fechamento para cada orçamento em aberto.

create table if not exists public.orcamentos_previsoes_fechamento (
  codigo_cliente_loja text not null,
  numero_orcamento text not null,
  previsao_fechamento date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint orcamentos_previsoes_fechamento_pkey
    primary key (codigo_cliente_loja, numero_orcamento),
  constraint orcamentos_previsoes_fechamento_primeiro_dia_mes_check
    check (extract(day from previsao_fechamento) = 1)
);

comment on table public.orcamentos_previsoes_fechamento is
  'Previsão de fechamento mensal informada manualmente por orçamento.';

create index if not exists idx_orcamentos_historico_alcada_codigo_numero
  on public.orcamentos_historico (
    codigo_cliente_loja,
    numero_orcamento,
    cliente_id
  )
  include (ramo);

create or replace function public.crm_orcamento_dentro_alcada(
  p_codigo_cliente_loja text,
  p_numero_orcamento text
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    auth.uid() is not null
    and (
      coalesce(public.is_admin(auth.uid()), false)
      or exists (
        select 1
        from public.profiles as perfil
        join public.orcamentos_historico as orcamento
          on orcamento.codigo_cliente_loja = p_codigo_cliente_loja
         and orcamento.numero_orcamento = p_numero_orcamento
        left join public.clientes as cliente
          on cliente.id = orcamento.cliente_id
        where perfil.id = auth.uid()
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
            or upper(trim(coalesce(cliente.estado, '')))
              = any (perfil.estados_permitidos)
          )
      )
    );
$$;

revoke all on function public.crm_orcamento_dentro_alcada(text, text)
  from public;
revoke all on function public.crm_orcamento_dentro_alcada(text, text)
  from anon;
grant execute on function public.crm_orcamento_dentro_alcada(text, text)
  to authenticated;

alter table public.orcamentos_previsoes_fechamento
  enable row level security;

revoke all on table public.orcamentos_previsoes_fechamento from anon;
grant select, insert, update, delete
  on table public.orcamentos_previsoes_fechamento
  to authenticated;
grant all on table public.orcamentos_previsoes_fechamento to service_role;

drop policy if exists "orcamentos_previsoes_select_alcada"
  on public.orcamentos_previsoes_fechamento;
create policy "orcamentos_previsoes_select_alcada"
  on public.orcamentos_previsoes_fechamento
  for select
  to authenticated
  using (
    public.crm_orcamento_dentro_alcada(
      codigo_cliente_loja,
      numero_orcamento
    )
  );

drop policy if exists "orcamentos_previsoes_insert_alcada"
  on public.orcamentos_previsoes_fechamento;
create policy "orcamentos_previsoes_insert_alcada"
  on public.orcamentos_previsoes_fechamento
  for insert
  to authenticated
  with check (
    public.crm_orcamento_dentro_alcada(
      codigo_cliente_loja,
      numero_orcamento
    )
  );

drop policy if exists "orcamentos_previsoes_update_alcada"
  on public.orcamentos_previsoes_fechamento;
create policy "orcamentos_previsoes_update_alcada"
  on public.orcamentos_previsoes_fechamento
  for update
  to authenticated
  using (
    public.crm_orcamento_dentro_alcada(
      codigo_cliente_loja,
      numero_orcamento
    )
  )
  with check (
    public.crm_orcamento_dentro_alcada(
      codigo_cliente_loja,
      numero_orcamento
    )
  );

drop policy if exists "orcamentos_previsoes_delete_alcada"
  on public.orcamentos_previsoes_fechamento;
create policy "orcamentos_previsoes_delete_alcada"
  on public.orcamentos_previsoes_fechamento
  for delete
  to authenticated
  using (
    public.crm_orcamento_dentro_alcada(
      codigo_cliente_loja,
      numero_orcamento
    )
  );

drop policy if exists "orcamentos_select_alcada"
  on public.orcamentos_historico;
create policy "orcamentos_select_alcada"
  on public.orcamentos_historico
  for select
  to authenticated
  using (
    public.crm_orcamento_dentro_alcada(
      codigo_cliente_loja,
      numero_orcamento
    )
  );
