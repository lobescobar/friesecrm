begin;

alter table public.profiles
  drop constraint if exists profiles_role_check;

alter table public.profiles
  add constraint profiles_role_check
  check (role = any (array['admin', 'vendedor', 'tecnica', 'pcp']::text[]));

comment on column public.profiles.role is
  'Perfil de acesso do CRM: admin, vendedor, tecnica ou pcp.';

commit;
