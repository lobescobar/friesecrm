do $$
declare
  v_job_id bigint;
begin
  select jobid
    into v_job_id
  from cron.job
  where jobname = 'crm-atualizacao-automatica-clientes'
  limit 1;

  if v_job_id is not null then
    perform cron.unschedule(v_job_id);
  end if;
end;
$$;

-- O pg_cron usa UTC. 15:15 e 23:15 UTC correspondem a 12:15 e 20:15
-- no horário de São Paulo (UTC-3).
select cron.schedule(
  'crm-atualizacao-automatica-clientes',
  '15 15,23 * * *',
  $request$
    select net.http_get(
      url := 'https://friesecrm.vercel.app/api/cron/atualizar-clientes-email',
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
