begin;

alter table public.clientes
  add column if not exists observacoes_lembrete_equipamento text null,
  add column if not exists observacoes_lembrete_codigo_maquina text null,
  add column if not exists observacoes_lembrete_contato_nome text null,
  add column if not exists observacoes_lembrete_contato_telefone text null,
  add column if not exists observacoes_lembrete_contato_email text null;

alter table public.clientes
  drop constraint if exists clientes_lembrete_equipamento_tamanho_check,
  drop constraint if exists clientes_lembrete_codigo_maquina_tamanho_check,
  drop constraint if exists clientes_lembrete_contato_nome_tamanho_check,
  drop constraint if exists clientes_lembrete_contato_telefone_tamanho_check,
  drop constraint if exists clientes_lembrete_contato_email_tamanho_check;

alter table public.clientes
  add constraint clientes_lembrete_equipamento_tamanho_check
    check (
      observacoes_lembrete_equipamento is null
      or char_length(observacoes_lembrete_equipamento) <= 250
    ),
  add constraint clientes_lembrete_codigo_maquina_tamanho_check
    check (
      observacoes_lembrete_codigo_maquina is null
      or char_length(observacoes_lembrete_codigo_maquina) <= 100
    ),
  add constraint clientes_lembrete_contato_nome_tamanho_check
    check (
      observacoes_lembrete_contato_nome is null
      or char_length(observacoes_lembrete_contato_nome) <= 250
    ),
  add constraint clientes_lembrete_contato_telefone_tamanho_check
    check (
      observacoes_lembrete_contato_telefone is null
      or char_length(observacoes_lembrete_contato_telefone) <= 80
    ),
  add constraint clientes_lembrete_contato_email_tamanho_check
    check (
      observacoes_lembrete_contato_email is null
      or char_length(observacoes_lembrete_contato_email) <= 254
    );

comment on column public.clientes.observacoes_lembrete_equipamento is
  'Equipamento relacionado ao lembrete agendado do cliente.';
comment on column public.clientes.observacoes_lembrete_codigo_maquina is
  'Código da máquina relacionado ao lembrete agendado do cliente.';
comment on column public.clientes.observacoes_lembrete_contato_nome is
  'Nome do contato relacionado ao lembrete agendado do cliente.';
comment on column public.clientes.observacoes_lembrete_contato_telefone is
  'Telefone do contato relacionado ao lembrete agendado do cliente.';
comment on column public.clientes.observacoes_lembrete_contato_email is
  'E-mail do contato relacionado ao lembrete agendado do cliente.';

create or replace function public.crm_bloquear_update_cliente_erp()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_role text := coalesce(
    current_setting('request.jwt.claim.role', true),
    ''
  );
  v_claims jsonb := coalesce(
    nullif(current_setting('request.jwt.claims', true), ''),
    '{}'
  )::jsonb;
begin
  if v_role = '' then
    v_role := coalesce(v_claims ->> 'role', '');
  end if;

  if v_role = 'service_role' then
    return new;
  end if;

  if auth.uid() is null then
    raise exception 'Usuário não autenticado.';
  end if;

  if new.observacoes_lembrete_em is distinct from old.observacoes_lembrete_em
    or new.observacoes_lembrete_descricao is distinct from old.observacoes_lembrete_descricao
    or new.observacoes_lembrete_equipamento is distinct from old.observacoes_lembrete_equipamento
    or new.observacoes_lembrete_codigo_maquina is distinct from old.observacoes_lembrete_codigo_maquina
    or new.observacoes_lembrete_contato_nome is distinct from old.observacoes_lembrete_contato_nome
    or new.observacoes_lembrete_contato_telefone is distinct from old.observacoes_lembrete_contato_telefone
    or new.observacoes_lembrete_contato_email is distinct from old.observacoes_lembrete_contato_email
  then
    new.observacoes_lembrete_processando_em = null;
    new.observacoes_lembrete_enviado_em = null;
    new.observacoes_lembrete_responsavel_email = null;
  elsif not public.is_admin(auth.uid()) then
    new.observacoes_lembrete_processando_em =
      old.observacoes_lembrete_processando_em;
    new.observacoes_lembrete_enviado_em = old.observacoes_lembrete_enviado_em;
    new.observacoes_lembrete_responsavel_email =
      old.observacoes_lembrete_responsavel_email;
  end if;

  if public.is_admin(auth.uid()) then
    return new;
  end if;

  if (
    to_jsonb(new) - array[
      'observacoes',
      'observacoes_lembrete_descricao',
      'observacoes_lembrete_equipamento',
      'observacoes_lembrete_codigo_maquina',
      'observacoes_lembrete_contato_nome',
      'observacoes_lembrete_contato_telefone',
      'observacoes_lembrete_contato_email',
      'observacoes_lembrete_em',
      'observacoes_lembrete_processando_em',
      'observacoes_lembrete_enviado_em',
      'observacoes_lembrete_responsavel_email',
      'updated_at'
    ]
  ) is distinct from (
    to_jsonb(old) - array[
      'observacoes',
      'observacoes_lembrete_descricao',
      'observacoes_lembrete_equipamento',
      'observacoes_lembrete_codigo_maquina',
      'observacoes_lembrete_contato_nome',
      'observacoes_lembrete_contato_telefone',
      'observacoes_lembrete_contato_email',
      'observacoes_lembrete_em',
      'observacoes_lembrete_processando_em',
      'observacoes_lembrete_enviado_em',
      'observacoes_lembrete_responsavel_email',
      'updated_at'
    ]
  ) then
    raise exception
      'Usuário comum só pode alterar observações e lembretes do cliente. Dados ERP são bloqueados.';
  end if;

  return new;
end;
$$;

revoke all on function public.crm_bloquear_update_cliente_erp()
  from public, anon, authenticated;

commit;
