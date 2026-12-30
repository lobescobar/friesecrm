create function public.proteger_conclusoes_acoes()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not coalesce(public.is_admin(auth.uid()), false) and exists (
    select 1 from jsonb_each(old.conclusao) as original(chave, valor)
    where original.chave like 'acao:%'
      and (old.conclusao ->> original.chave) ~ '[^[:space:]]'
      and (new.conclusao -> original.chave) is distinct from original.valor
  ) then
    raise exception 'Somente administradores podem alterar conclusões salvas.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke execute on function public.proteger_conclusoes_acoes() from public, anon, authenticated;

create trigger proteger_conclusoes_acoes
before update on public.chamados_assistencia_tecnica
for each row when (old.conclusao is distinct from new.conclusao)
execute function public.proteger_conclusoes_acoes();
