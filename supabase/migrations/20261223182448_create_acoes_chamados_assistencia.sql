begin;

create table if not exists public.chamados_assistencia_acoes (
  id uuid primary key default gen_random_uuid(),
  chamado_id uuid not null
    references public.chamados_assistencia_tecnica(id) on delete cascade,
  descricao text not null
    check (char_length(trim(descricao)) between 3 and 1000),
  responsavel_email text not null
    check (char_length(trim(responsavel_email)) between 5 and 254),
  data_prevista timestamptz null,
  criado_por uuid not null default auth.uid()
    references auth.users(id) on delete restrict,
  criado_por_email text not null
    check (char_length(trim(criado_por_email)) between 5 and 254),
  alerta_enviado_em timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.chamados_assistencia_acoes is
  'Historico imutavel das acoes atribuidas em cada chamado tecnico.';

create index if not exists chamados_assistencia_acoes_chamado_idx
  on public.chamados_assistencia_acoes (chamado_id, created_at desc);

create index if not exists chamados_assistencia_acoes_responsavel_idx
  on public.chamados_assistencia_acoes (lower(responsavel_email), created_at desc);

create or replace function public.crm_atualizar_acao_chamado_assistencia()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $function$
begin
  new.id = old.id;
  new.chamado_id = old.chamado_id;
  new.descricao = old.descricao;
  new.responsavel_email = old.responsavel_email;
  new.data_prevista = old.data_prevista;
  new.criado_por = old.criado_por;
  new.criado_por_email = old.criado_por_email;
  new.created_at = old.created_at;
  new.updated_at = now();
  return new;
end;
$function$;

revoke all on function public.crm_atualizar_acao_chamado_assistencia()
  from public, anon, authenticated;

drop trigger if exists trg_chamados_assistencia_acoes_updated_at
  on public.chamados_assistencia_acoes;

create trigger trg_chamados_assistencia_acoes_updated_at
before update on public.chamados_assistencia_acoes
for each row
execute function public.crm_atualizar_acao_chamado_assistencia();

alter table public.chamados_assistencia_acoes enable row level security;

revoke all on public.chamados_assistencia_acoes from anon;
grant select, insert, update on public.chamados_assistencia_acoes
  to authenticated;

drop policy if exists "chamados_acoes_select_alcada"
  on public.chamados_assistencia_acoes;
drop policy if exists "chamados_acoes_insert_alcada"
  on public.chamados_assistencia_acoes;
drop policy if exists "chamados_acoes_update_alcada"
  on public.chamados_assistencia_acoes;

create policy "chamados_acoes_select_alcada"
on public.chamados_assistencia_acoes
for select
to authenticated
using (
  exists (
    select 1
    from public.chamados_assistencia_tecnica as chamado
    where chamado.id = chamado_id
  )
);

create policy "chamados_acoes_insert_alcada"
on public.chamados_assistencia_acoes
for insert
to authenticated
with check (
  criado_por = (select auth.uid())
  and exists (
    select 1
    from public.chamados_assistencia_tecnica as chamado
    where chamado.id = chamado_id
      and chamado.status <> 'concluido'
  )
);

create policy "chamados_acoes_update_alcada"
on public.chamados_assistencia_acoes
for update
to authenticated
using (
  exists (
    select 1
    from public.chamados_assistencia_tecnica as chamado
    where chamado.id = chamado_id
  )
)
with check (
  exists (
    select 1
    from public.chamados_assistencia_tecnica as chamado
    where chamado.id = chamado_id
  )
);

insert into public.chamados_assistencia_acoes (
  chamado_id,
  descricao,
  responsavel_email,
  data_prevista,
  criado_por,
  criado_por_email,
  alerta_enviado_em,
  created_at,
  updated_at
)
select
  chamado.id,
  trim(chamado.dados ->> 'acao'),
  lower(trim(chamado.responsavel_email)),
  chamado.data_prevista,
  chamado.solicitante_id,
  lower(trim(chamado.solicitante_email)),
  chamado.alerta_responsavel_enviado_em,
  chamado.created_at,
  chamado.created_at
from public.chamados_assistencia_tecnica as chamado
where nullif(trim(chamado.dados ->> 'acao'), '') is not null
  and nullif(trim(chamado.responsavel_email), '') is not null
  and not exists (
    select 1
    from public.chamados_assistencia_acoes as acao
    where acao.chamado_id = chamado.id
  );

commit;
