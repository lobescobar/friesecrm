alter policy pcp_leitura on public.pcp_programacao
using ((select public.is_admin(auth.uid())));
