create table if not exists public.importacoes_automaticas_orcamentos (
  id uuid primary key default gen_random_uuid(),
  message_id text not null unique,
  internet_message_id text null,
  caixa_postal text not null,
  assunto text not null,
  recebido_em timestamptz not null,
  anexo_nome text not null,
  status text not null default 'processando'
    check (status in ('processando', 'concluido', 'erro')),
  resultado jsonb null,
  erro text null,
  concluido_em timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.importacoes_automaticas_orcamentos is
  'Controle idempotente das importações automáticas de orçamentos recebidas por e-mail.';

create index if not exists importacoes_automaticas_orcamentos_recebido_idx
  on public.importacoes_automaticas_orcamentos (recebido_em desc, status);

alter table public.importacoes_automaticas_orcamentos enable row level security;

revoke all on table public.importacoes_automaticas_orcamentos from public;
revoke all on table public.importacoes_automaticas_orcamentos from anon;
revoke all on table public.importacoes_automaticas_orcamentos from authenticated;
grant select, insert, update on table public.importacoes_automaticas_orcamentos
  to service_role;

create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

do $$
declare
  v_job_id bigint;
begin
  select jobid
    into v_job_id
  from cron.job
  where jobname = 'crm-atualizacao-automatica-orcamentos'
  limit 1;

  if v_job_id is not null then
    perform cron.unschedule(v_job_id);
  end if;
end;
$$;

-- O pg_cron usa UTC. 15:30 e 23:30 UTC correspondem a 12:30 e 20:30
-- no horário de São Paulo (UTC-3).
select cron.schedule(
  'crm-atualizacao-automatica-orcamentos',
  '30 15,23 * * *',
  $request$
    select net.http_get(
      url := 'https://friesecrm.vercel.app/api/cron/atualizar-orcamentos-email',
      headers := jsonb_build_object(
        'Authorization',
        'Bearer ' || (
          select decrypted_secret
          from vault.decrypted_secrets
          where name = 'crm_reminder_dispatch_secret'
          limit 1
        )
      ),
      timeout_milliseconds := 300000
    );
  $request$
);
