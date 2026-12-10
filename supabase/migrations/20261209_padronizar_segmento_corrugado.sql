-- Padroniza o segmento comercial para o nome oficial "Corrugado".
-- O valor legado "Corrugados" continua aceito pela aplicacao apenas para leitura.

update public.clientes
set segmento = 'Corrugado'
where lower(trim(coalesce(segmento, ''))) in ('corrugado', 'corrugados')
  and segmento is distinct from 'Corrugado';

update public.profiles as perfil
set segmentos_permitidos = (
  select coalesce(array_agg(segmento order by segmento), array[]::text[])
  from (
    select distinct
      case
        when lower(trim(valor)) in ('corrugado', 'corrugados')
          then 'Corrugado'
        else trim(valor)
      end as segmento
    from unnest(
      coalesce(perfil.segmentos_permitidos, array[]::text[])
    ) as item(valor)
    where trim(valor) <> ''
  ) as segmentos_normalizados
)
where exists (
  select 1
  from unnest(
    coalesce(perfil.segmentos_permitidos, array[]::text[])
  ) as item(valor)
  where lower(trim(valor)) in ('corrugado', 'corrugados')
);

update public.regras_cancelamento_segmentos
set
  segmento = 'Corrugado',
  segmento_normalizado = 'corrugado',
  updated_at = now()
where lower(trim(coalesce(segmento_normalizado, segmento, '')))
  in ('corrugado', 'corrugados');
