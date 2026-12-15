begin;

create sequence if not exists public.chamados_assistencia_numero_seq
  as bigint
  minvalue 1
  maxvalue 999999
  start with 1
  increment by 1
  no cycle;

alter table public.chamados_assistencia_tecnica
  add column if not exists numero_chamado text;

do $$
declare
  chamado record;
begin
  for chamado in
    select id
    from public.chamados_assistencia_tecnica
    where numero_chamado is null
    order by created_at, id
  loop
    update public.chamados_assistencia_tecnica
    set numero_chamado = 'TEC-' || lpad(
      nextval('public.chamados_assistencia_numero_seq')::text,
      6,
      '0'
    )
    where id = chamado.id;
  end loop;
end;
$$;

select setval(
  'public.chamados_assistencia_numero_seq',
  greatest(
    coalesce(
      (
        select max(substring(numero_chamado from 5)::bigint)
        from public.chamados_assistencia_tecnica
        where numero_chamado ~ '^TEC-[0-9]{6}$'
      ),
      0
    ) + 1,
    1
  ),
  false
);

create or replace function public.crm_gerar_numero_chamado_assistencia()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.numero_chamado := 'TEC-' || lpad(
    nextval('public.chamados_assistencia_numero_seq')::text,
    6,
    '0'
  );
  return new;
end;
$$;

revoke all on function public.crm_gerar_numero_chamado_assistencia()
  from public, anon, authenticated;
revoke all on sequence public.chamados_assistencia_numero_seq
  from public, anon, authenticated;

drop trigger if exists trg_chamados_assistencia_numero
  on public.chamados_assistencia_tecnica;

create trigger trg_chamados_assistencia_numero
before insert on public.chamados_assistencia_tecnica
for each row
execute function public.crm_gerar_numero_chamado_assistencia();

alter table public.chamados_assistencia_tecnica
  alter column numero_chamado set not null;

alter table public.chamados_assistencia_tecnica
  drop constraint if exists chamados_assistencia_numero_formato_check;

alter table public.chamados_assistencia_tecnica
  add constraint chamados_assistencia_numero_formato_check
  check (numero_chamado ~ '^TEC-[0-9]{6}$');

create unique index if not exists chamados_assistencia_numero_uidx
  on public.chamados_assistencia_tecnica (numero_chamado);

create or replace function public.crm_atualizar_chamado_assistencia()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  new.id = old.id;
  new.numero_chamado = old.numero_chamado;
  new.cliente_id = old.cliente_id;
  new.solicitante_id = old.solicitante_id;
  new.solicitante_email = old.solicitante_email;
  new.created_at = old.created_at;
  new.updated_at = now();
  return new;
end;
$$;

comment on column public.chamados_assistencia_tecnica.numero_chamado is
  'Numero sequencial imutavel do chamado no formato TEC-XXXXXX.';

commit;
