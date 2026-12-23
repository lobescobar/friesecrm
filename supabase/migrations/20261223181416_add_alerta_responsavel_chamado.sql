begin;

alter table public.chamados_assistencia_tecnica
  add column if not exists alerta_responsavel_enviado_em timestamptz null;

comment on column public.chamados_assistencia_tecnica.alerta_responsavel_enviado_em is
  'Instante em que o alerta de abertura foi enviado ao responsavel pelo chamado.';

commit;
