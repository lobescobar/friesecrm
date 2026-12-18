begin;

alter table public.clientes
  add column if not exists observacoes_lembrete_titulo text null;

alter table public.clientes
  drop constraint if exists clientes_observacoes_lembrete_titulo_tamanho_check;

alter table public.clientes
  add constraint clientes_observacoes_lembrete_titulo_tamanho_check
  check (
    observacoes_lembrete_titulo is null
    or char_length(observacoes_lembrete_titulo) <= 180
  );

update public.clientes
set observacoes_lembrete_titulo = left(
  coalesce(
    nullif(trim(observacoes_lembrete_descricao), ''),
    nullif(trim(observacoes), ''),
    'Lembrete de cliente'
  ),
  180
)
where observacoes_lembrete_em is not null
  and nullif(trim(observacoes_lembrete_titulo), '') is null;

comment on column public.clientes.observacoes_lembrete_titulo is
  'Título específico do lembrete agendado do cliente.';

create table if not exists public.clientes_historico_ocorrencias (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.clientes(id) on delete cascade,
  descricao text not null
    check (char_length(trim(descricao)) between 3 and 5000),
  criado_por uuid null references auth.users(id) on delete set null,
  criado_por_email text null
    check (
      criado_por_email is null
      or char_length(trim(criado_por_email)) between 5 and 254
    ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.clientes_historico_ocorrencias is
  'Ocorrências individuais e datadas do histórico dos clientes.';

create index if not exists clientes_historico_ocorrencias_cliente_data_idx
  on public.clientes_historico_ocorrencias (cliente_id, created_at desc);

insert into public.clientes_historico_ocorrencias (
  cliente_id,
  descricao,
  criado_por,
  criado_por_email,
  created_at,
  updated_at
)
select
  cliente.id,
  left(trim(cliente.observacoes), 5000),
  null,
  null,
  coalesce(cliente.created_at, now()),
  coalesce(cliente.created_at, now())
from public.clientes as cliente
where nullif(trim(cliente.observacoes), '') is not null
  and not exists (
    select 1
    from public.clientes_historico_ocorrencias as ocorrencia
    where ocorrencia.cliente_id = cliente.id
  );

create or replace function public.crm_atualizar_historico_cliente()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  new.id = old.id;
  new.cliente_id = old.cliente_id;
  new.criado_por = old.criado_por;
  new.criado_por_email = old.criado_por_email;
  new.created_at = old.created_at;
  new.updated_at = now();
  return new;
end;
$$;

revoke all on function public.crm_atualizar_historico_cliente()
  from public, anon, authenticated;

drop trigger if exists trg_clientes_historico_updated_at
  on public.clientes_historico_ocorrencias;

create trigger trg_clientes_historico_updated_at
before update on public.clientes_historico_ocorrencias
for each row
execute function public.crm_atualizar_historico_cliente();

create or replace function public.crm_sincronizar_observacoes_cliente()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cliente_id uuid;
begin
  if TG_OP = 'DELETE' then
    v_cliente_id := old.cliente_id;
  else
    v_cliente_id := new.cliente_id;
  end if;

  update public.clientes as cliente
  set observacoes = (
    select string_agg(
      '[' || to_char(
        ocorrencia.created_at at time zone 'America/Sao_Paulo',
        'DD/MM/YYYY HH24:MI'
      ) || '] ' || trim(ocorrencia.descricao),
      E'\n\n'
      order by ocorrencia.created_at asc, ocorrencia.id asc
    )
    from public.clientes_historico_ocorrencias as ocorrencia
    where ocorrencia.cliente_id = v_cliente_id
  )
  where cliente.id = v_cliente_id;

  if TG_OP = 'DELETE' then
    return old;
  end if;

  return new;
end;
$$;

revoke all on function public.crm_sincronizar_observacoes_cliente()
  from public, anon, authenticated;

drop trigger if exists trg_clientes_historico_sincronizar
  on public.clientes_historico_ocorrencias;

create trigger trg_clientes_historico_sincronizar
after insert or update or delete on public.clientes_historico_ocorrencias
for each row
execute function public.crm_sincronizar_observacoes_cliente();

alter table public.clientes_historico_ocorrencias enable row level security;

revoke all on public.clientes_historico_ocorrencias from anon;
grant select, insert, update on public.clientes_historico_ocorrencias
  to authenticated;

drop policy if exists "clientes_historico_select_alcada"
  on public.clientes_historico_ocorrencias;
drop policy if exists "clientes_historico_insert_alcada"
  on public.clientes_historico_ocorrencias;
drop policy if exists "clientes_historico_update_admin"
  on public.clientes_historico_ocorrencias;

create policy "clientes_historico_select_alcada"
on public.clientes_historico_ocorrencias
for select
to authenticated
using (public.crm_cliente_id_dentro_alcada(cliente_id));

create policy "clientes_historico_insert_alcada"
on public.clientes_historico_ocorrencias
for insert
to authenticated
with check (
  public.crm_cliente_id_dentro_alcada(cliente_id)
  and (
    criado_por is null
    or criado_por = auth.uid()
    or public.is_admin(auth.uid())
  )
);

create policy "clientes_historico_update_admin"
on public.clientes_historico_ocorrencias
for update
to authenticated
using (
  public.crm_cliente_id_dentro_alcada(cliente_id)
  and public.is_admin(auth.uid())
)
with check (
  public.crm_cliente_id_dentro_alcada(cliente_id)
  and public.is_admin(auth.uid())
);

create or replace function public.crm_audit_clientes_historico()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if TG_OP = 'INSERT' then
    perform public.crm_audit_registrar(
      'clientes_historico_ocorrencias', new.id::text, new.cliente_id, 'insert',
      null, to_jsonb(new), jsonb_build_object('operacao', TG_OP), 'trigger'
    );
    return new;
  end if;

  if TG_OP = 'UPDATE' then
    if to_jsonb(new) is distinct from to_jsonb(old) then
      perform public.crm_audit_registrar(
        'clientes_historico_ocorrencias', new.id::text, new.cliente_id, 'update',
        to_jsonb(old), to_jsonb(new), jsonb_build_object('operacao', TG_OP), 'trigger'
      );
    end if;
    return new;
  end if;

  return null;
end;
$$;

revoke all on function public.crm_audit_clientes_historico()
  from public, anon, authenticated;

drop trigger if exists trg_audit_clientes_historico
  on public.clientes_historico_ocorrencias;

create trigger trg_audit_clientes_historico
after insert or update on public.clientes_historico_ocorrencias
for each row
execute function public.crm_audit_clientes_historico();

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
    or new.observacoes_lembrete_titulo is distinct from old.observacoes_lembrete_titulo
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
      'observacoes_lembrete_titulo',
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
      'observacoes_lembrete_titulo',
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

create or replace function public.crm_claim_lembretes_observacoes(
  p_agora timestamptz,
  p_limite integer default 100
)
returns setof public.clientes
language plpgsql
security definer
set search_path = public
as $$
begin
  return query
  with candidatas as (
    select cliente.id
    from public.clientes as cliente
    where cliente.observacoes_lembrete_em is not null
      and cliente.observacoes_lembrete_em <= p_agora
      and nullif(trim(cliente.observacoes_lembrete_titulo), '') is not null
      and nullif(
        trim(
          coalesce(
            cliente.observacoes_lembrete_descricao,
            cliente.observacoes
          )
        ),
        ''
      ) is not null
      and cliente.observacoes_lembrete_enviado_em is null
      and (
        cliente.observacoes_lembrete_processando_em is null
        or cliente.observacoes_lembrete_processando_em
          < p_agora - interval '15 minutes'
      )
    order by cliente.observacoes_lembrete_em asc
    for update skip locked
    limit greatest(1, least(coalesce(p_limite, 100), 500))
  ), reservadas as (
    update public.clientes as cliente
    set observacoes_lembrete_processando_em = p_agora
    from candidatas
    where cliente.id = candidatas.id
    returning cliente.*
  )
  select * from reservadas;
end;
$$;

revoke all on function public.crm_claim_lembretes_observacoes(
  timestamptz,
  integer
) from public, anon, authenticated;

grant execute on function public.crm_claim_lembretes_observacoes(
  timestamptz,
  integer
) to service_role;

commit;
