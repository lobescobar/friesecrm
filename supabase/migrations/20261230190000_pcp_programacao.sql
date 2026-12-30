create table public.pcp_programacao (
  linha integer primary key check (linha >= 5),
  valores jsonb not null check (jsonb_typeof(valores) = 'array' and jsonb_array_length(valores) = 35)
);
comment on column public.pcp_programacao.valores is
  'Valores de dados na ordem C,D,H,B,G,E,J,K,L,M,N,P:AM. Datas ISO, sem fórmulas.';
alter table public.pcp_programacao enable row level security;
revoke all on public.pcp_programacao from public, anon, authenticated;
grant select on public.pcp_programacao to authenticated;
create policy pcp_leitura on public.pcp_programacao for select to authenticated
using (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role in ('admin','pcp')));
