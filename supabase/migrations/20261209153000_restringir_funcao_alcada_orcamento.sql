-- A função é usada pelas políticas RLS e não deve ser exposta a visitantes.

revoke all on function public.crm_orcamento_dentro_alcada(text, text)
  from anon;
