CREATE OR REPLACE FUNCTION public.crm_claim_lembretes_acoes(
  p_agora timestamptz,
  p_ate timestamptz,
  p_limite integer DEFAULT 100
)
RETURNS SETOF public.orcamentos_interacoes
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  WITH candidatas AS (
    SELECT oi.id
    FROM public.orcamentos_interacoes AS oi
    WHERE oi.data_retorno >= p_agora - interval '14 days'
      AND oi.data_retorno <= p_ate
      AND oi.proximo_passo IS NOT NULL
      AND btrim(oi.proximo_passo) <> ''
      AND oi.lembrete_enviado_em IS NULL
      AND (
        oi.lembrete_processando_em IS NULL
        OR oi.lembrete_processando_em < p_agora - interval '15 minutes'
      )
    ORDER BY oi.data_retorno ASC
    FOR UPDATE SKIP LOCKED
    LIMIT greatest(1, least(coalesce(p_limite, 100), 500))
  ), reservadas AS (
    UPDATE public.orcamentos_interacoes AS oi
    SET lembrete_processando_em = p_agora
    FROM candidatas
    WHERE oi.id = candidatas.id
    RETURNING oi.*
  )
  SELECT * FROM reservadas;
END;
$$;

REVOKE ALL ON FUNCTION public.crm_claim_lembretes_acoes(
  timestamptz,
  timestamptz,
  integer
) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.crm_claim_lembretes_acoes(
  timestamptz,
  timestamptz,
  integer
) TO service_role;
