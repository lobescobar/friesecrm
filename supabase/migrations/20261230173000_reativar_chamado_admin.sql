create function public.validar_reativacao_chamado()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not coalesce(public.is_admin(auth.uid()), false) then
    raise exception 'Somente administradores podem reativar chamados.'
      using errcode = '42501';
  end if;
  new.concluido_em := null;
  new.concluido_por := null;
  new.concluido_por_email := null;
  new.confirmacao_vendas_enviada_em := null;
  return new;
end;
$$;

revoke execute on function public.validar_reativacao_chamado() from public, anon, authenticated;

create trigger validar_reativacao_chamado
before update on public.chamados_assistencia_tecnica
for each row when (old.status = 'concluido' and new.status <> 'concluido')
execute function public.validar_reativacao_chamado();
