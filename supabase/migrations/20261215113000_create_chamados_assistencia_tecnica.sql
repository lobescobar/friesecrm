begin;

create extension if not exists pgcrypto;

create table if not exists public.chamados_assistencia_tecnica (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.clientes(id) on delete restrict,
  tipo text not null check (
    tipo = any (array[
      'afericao_fabricacao'::text,
      'problema_peca_friese'::text,
      'treinamento_operacional'::text,
      'apoio_linha_cliente'::text,
      'monitoramento_peca_teste'::text
    ])
  ),
  status text not null default 'aberto' check (
    status = any (array[
      'aberto'::text,
      'em_andamento'::text,
      'aguardando_cliente'::text,
      'concluido'::text
    ])
  ),
  titulo text not null check (char_length(trim(titulo)) between 3 and 180),
  solicitante_id uuid not null default auth.uid() references auth.users(id) on delete restrict,
  solicitante_email text not null check (char_length(trim(solicitante_email)) between 5 and 254),
  responsavel_email text null check (
    responsavel_email is null or char_length(trim(responsavel_email)) between 5 and 254
  ),
  data_prevista timestamptz null,
  orcamento_numero text null check (
    orcamento_numero is null or char_length(trim(orcamento_numero)) <= 50
  ),
  item_numero text null check (
    item_numero is null or char_length(trim(item_numero)) <= 80
  ),
  dados jsonb not null default '{}'::jsonb check (jsonb_typeof(dados) = 'object'),
  conclusao jsonb not null default '{}'::jsonb check (jsonb_typeof(conclusao) = 'object'),
  observacoes text null check (observacoes is null or char_length(observacoes) <= 12000),
  concluido_em timestamptz null,
  concluido_por uuid null references auth.users(id) on delete set null,
  concluido_por_email text null check (
    concluido_por_email is null or char_length(trim(concluido_por_email)) between 5 and 254
  ),
  confirmacao_vendas_enviada_em timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    (status <> 'concluido' and concluido_em is null)
    or (status = 'concluido' and concluido_em is not null)
  )
);

comment on table public.chamados_assistencia_tecnica is
  'Ocorrencias de assistencia tecnica e engenharia vinculadas aos clientes do CRM.';

create index if not exists chamados_assistencia_cliente_status_idx
  on public.chamados_assistencia_tecnica (cliente_id, status, created_at desc);

create index if not exists chamados_assistencia_responsavel_idx
  on public.chamados_assistencia_tecnica (lower(responsavel_email), status)
  where responsavel_email is not null;

create index if not exists chamados_assistencia_previsao_idx
  on public.chamados_assistencia_tecnica (data_prevista)
  where status <> 'concluido' and data_prevista is not null;

create or replace function public.crm_atualizar_chamado_assistencia()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  new.id = old.id;
  new.cliente_id = old.cliente_id;
  new.solicitante_id = old.solicitante_id;
  new.solicitante_email = old.solicitante_email;
  new.created_at = old.created_at;
  new.updated_at = now();
  return new;
end;
$$;

revoke all on function public.crm_atualizar_chamado_assistencia()
  from public, anon, authenticated;

drop trigger if exists trg_chamados_assistencia_updated_at
  on public.chamados_assistencia_tecnica;

create trigger trg_chamados_assistencia_updated_at
before update on public.chamados_assistencia_tecnica
for each row
execute function public.crm_atualizar_chamado_assistencia();

alter table public.chamados_assistencia_tecnica enable row level security;

revoke all on public.chamados_assistencia_tecnica from anon;
grant select, insert, update on public.chamados_assistencia_tecnica to authenticated;

drop policy if exists "chamados_assistencia_select_alcada"
  on public.chamados_assistencia_tecnica;
drop policy if exists "chamados_assistencia_insert_alcada"
  on public.chamados_assistencia_tecnica;
drop policy if exists "chamados_assistencia_update_alcada"
  on public.chamados_assistencia_tecnica;

create policy "chamados_assistencia_select_alcada"
on public.chamados_assistencia_tecnica
for select
to authenticated
using ((select public.crm_cliente_id_dentro_alcada(cliente_id)));

create policy "chamados_assistencia_insert_alcada"
on public.chamados_assistencia_tecnica
for insert
to authenticated
with check (
  (select public.crm_cliente_id_dentro_alcada(cliente_id))
  and solicitante_id = (select auth.uid())
);

create policy "chamados_assistencia_update_alcada"
on public.chamados_assistencia_tecnica
for update
to authenticated
using ((select public.crm_cliente_id_dentro_alcada(cliente_id)))
with check (
  (select public.crm_cliente_id_dentro_alcada(cliente_id))
  and (concluido_por is null or concluido_por = (select auth.uid()))
);

create or replace function public.crm_audit_chamados_assistencia()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if TG_OP = 'INSERT' then
    perform public.crm_audit_registrar(
      'chamados_assistencia_tecnica', new.id::text, new.cliente_id, 'insert',
      null, to_jsonb(new), jsonb_build_object('operacao', TG_OP), 'trigger'
    );
    return new;
  end if;

  if TG_OP = 'UPDATE' then
    if to_jsonb(new) is distinct from to_jsonb(old) then
      perform public.crm_audit_registrar(
        'chamados_assistencia_tecnica', new.id::text, new.cliente_id, 'update',
        to_jsonb(old), to_jsonb(new), jsonb_build_object('operacao', TG_OP), 'trigger'
      );
    end if;
    return new;
  end if;

  return null;
end;
$$;

revoke all on function public.crm_audit_chamados_assistencia()
  from public, anon, authenticated;

drop trigger if exists trg_audit_chamados_assistencia
  on public.chamados_assistencia_tecnica;

create trigger trg_audit_chamados_assistencia
after insert or update on public.chamados_assistencia_tecnica
for each row
execute function public.crm_audit_chamados_assistencia();

commit;
