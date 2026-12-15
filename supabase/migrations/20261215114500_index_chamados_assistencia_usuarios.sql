begin;

create index if not exists chamados_assistencia_solicitante_idx
  on public.chamados_assistencia_tecnica (solicitante_id);

create index if not exists chamados_assistencia_concluido_por_idx
  on public.chamados_assistencia_tecnica (concluido_por)
  where concluido_por is not null;

commit;
