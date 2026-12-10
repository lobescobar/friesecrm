import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import {
  buscarOrigemImportacaoOrcamentosAtual,
  montarSufixoCacheOrigemImportacao
} from '../lib/origemImportacaoOrcamentos';
import { MESES_HISTORICO_ORCAMENTOS } from '../utils/constants';
import {
  CACHE_TTL_CURTO_MS,
  lerCacheSessao,
  salvarCacheSessao
} from '../utils/sessionCache';

export type OrcamentoAbertoResumo = {
  chave: string;
  cliente_id: string | null;
  codigo_cliente: string;
  codigo_cliente_loja: string;
  nome_cliente: string;
  estado: string;
  segmento: string;
  vendedores_email: string[];
  numero_orcamento: string;
  data_emissao: string;
  quantidade_itens: number;
  previsao_fechamento: string | null;
};

type PrevisaoFechamento = {
  codigo_cliente_loja: string;
  numero_orcamento: string;
  previsao_fechamento: string;
};

type StatusOrcamento = 'A' | 'B' | 'C';

type ClienteRelacionado = {
  id?: string | null;
  empresa?: string | null;
  razao_social?: string | null;
  nome_fantasia?: string | null;
  estado?: string | null;
  segmento?: string | null;
};

type VendedorAlcada = {
  email: string;
  segmentos_permitidos: string[] | null;
  estados_permitidos: string[] | null;
};

type LinhaOrcamentoHistorico = {
  id: string;
  cliente_id: string | null;
  codigo_cliente: string | null;
  codigo_cliente_loja: string | null;
  numero_orcamento: string | null;
  numero_it_completo: string | null;
  data_emissao: string | null;
  status: StatusOrcamento;
  ramo?: string | null;
  clientes?: ClienteRelacionado | ClienteRelacionado[] | null;
};

type OrcamentoAgrupadoComStatus = OrcamentoAbertoResumo & {
  statusFinal: StatusOrcamento;
};

type EstadoOrcamentosAbertos = {
  orcamentos: OrcamentoAbertoResumo[];
  loading: boolean;
  error: string | null;
};

const estadoInicial: EstadoOrcamentosAbertos = {
  orcamentos: [],
  loading: false,
  error: null
};

const TAMANHO_PAGINA_SUPABASE = 1000;

// Chave atualizada para não reutilizar cache antigo calculado com regra anterior.
// Regra atual:
// 1. Agrupar por codigo_cliente_loja + numero_orcamento.
// 2. Status final vem do status atual importado:
//    A = Aberto
//    B = Fechado
//    C = Cancelado
const CHAVE_CACHE_ORCAMENTOS_ABERTOS =
  'orcamentos-abertos:v11-previsao-fechamento';

function montarChaveCacheOrcamentosAbertos(origemImportacao: string | null) {
  return `${CHAVE_CACHE_ORCAMENTOS_ABERTOS}:${montarSufixoCacheOrigemImportacao(
    origemImportacao
  )}`;
}

function calcularDataLimiteHistoricoOrcamentos() {
  const data = new Date();
  data.setMonth(data.getMonth() - MESES_HISTORICO_ORCAMENTOS);
  return data.toISOString().slice(0, 10);
}

function obterClienteRelacionado(
  clientes?: ClienteRelacionado | ClienteRelacionado[] | null
) {
  if (Array.isArray(clientes)) {
    return clientes[0] || null;
  }

  return clientes || null;
}

function obterNomeCliente(linha: LinhaOrcamentoHistorico) {
  const cliente = obterClienteRelacionado(linha.clientes);

  return (
    cliente?.empresa ||
    cliente?.razao_social ||
    cliente?.nome_fantasia ||
    'Cliente sem nome'
  );
}

function obterCampoCliente(
  linha: LinhaOrcamentoHistorico,
  campo: 'estado' | 'segmento'
) {
  const cliente = obterClienteRelacionado(linha.clientes);

  return normalizarTexto(cliente?.[campo]);
}

function normalizarTexto(valor?: string | null) {
  return String(valor || '').trim();
}

function normalizarChave(valor?: string | null) {
  return normalizarTexto(valor)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function normalizarSegmentoAlcada(valor?: string | null) {
  const segmento = normalizarChave(valor);

  return segmento === 'corrugados' ? 'corrugado' : segmento;
}

function obterSegmentoOrcamento(linha: LinhaOrcamentoHistorico) {
  return obterCampoCliente(linha, 'segmento') || normalizarTexto(linha.ramo);
}

function obterNumeroPrincipal(linha: LinhaOrcamentoHistorico) {
  const numeroOrcamento = normalizarTexto(linha.numero_orcamento);

  if (numeroOrcamento) {
    return numeroOrcamento;
  }

  return normalizarTexto(linha.numero_it_completo).split('-')[0] || '';
}

function obterCodigoCliente(linha: LinhaOrcamentoHistorico) {
  const codigoCliente = normalizarTexto(linha.codigo_cliente);

  if (codigoCliente) {
    return codigoCliente;
  }

  return normalizarTexto(linha.codigo_cliente_loja).split('-')[0] || '';
}

function escolherStatusFinal(
  _statusAtual: StatusOrcamento,
  novoStatus: StatusOrcamento
) {
  // Regra oficial definida:
  // A = Aberto
  // B = Fechado
  // C = Cancelado
  //
  // A cada upload da planilha, o CRM deve considerar o status atual
  // importado para o orçamento agrupado por:
  // codigo_cliente_loja + numero_orcamento.
  //
  // Portanto, não existe mais prioridade B > C > A.
  // O status final passa a ser o status atual recebido/importado.
  return novoStatus;
}

function removerCamposInternos(
  orcamento: OrcamentoAgrupadoComStatus
): OrcamentoAbertoResumo {
  return {
    chave: orcamento.chave,
    cliente_id: orcamento.cliente_id,
    codigo_cliente: orcamento.codigo_cliente,
    codigo_cliente_loja: orcamento.codigo_cliente_loja,
    nome_cliente: orcamento.nome_cliente,
    estado: orcamento.estado,
    segmento: orcamento.segmento,
    vendedores_email: orcamento.vendedores_email,
    numero_orcamento: orcamento.numero_orcamento,
    data_emissao: orcamento.data_emissao,
    quantidade_itens: orcamento.quantidade_itens,
    previsao_fechamento: orcamento.previsao_fechamento
  };
}

function agruparEFiltrarOrcamentosAbertos(
  linhas: LinhaOrcamentoHistorico[]
): OrcamentoAbertoResumo[] {
  const mapa = new Map<string, OrcamentoAgrupadoComStatus>();

  linhas.forEach((linha) => {
    const codigoClienteLoja = normalizarTexto(linha.codigo_cliente_loja);
    const numeroOrcamento = obterNumeroPrincipal(linha);
    const dataEmissao = normalizarTexto(linha.data_emissao);

    if (!codigoClienteLoja || !numeroOrcamento || !dataEmissao) {
      return;
    }

    const chave = `${codigoClienteLoja}|${numeroOrcamento}`;
    const existente = mapa.get(chave);

    if (!existente) {
      mapa.set(chave, {
        chave,
        cliente_id: linha.cliente_id,
        codigo_cliente: obterCodigoCliente(linha),
        codigo_cliente_loja: codigoClienteLoja,
        nome_cliente: obterNomeCliente(linha),
        estado: obterCampoCliente(linha, 'estado').toUpperCase(),
        segmento: obterSegmentoOrcamento(linha),
        vendedores_email: [],
        numero_orcamento: numeroOrcamento,
        data_emissao: dataEmissao,
        quantidade_itens: 1,
        previsao_fechamento: null,
        statusFinal: linha.status
      });
      return;
    }

    mapa.set(chave, {
      ...existente,
      estado:
        existente.estado || obterCampoCliente(linha, 'estado').toUpperCase(),
      segmento:
        existente.segmento || obterSegmentoOrcamento(linha),
      data_emissao:
        dataEmissao > existente.data_emissao
          ? dataEmissao
          : existente.data_emissao,
      quantidade_itens: existente.quantidade_itens + 1,
      statusFinal: escolherStatusFinal(existente.statusFinal, linha.status)
    });
  });

  return Array.from(mapa.values())
    .filter((orcamento) => orcamento.statusFinal === 'A')
    .map(removerCamposInternos)
    .sort((a, b) => {
      const clienteComparacao = a.codigo_cliente_loja.localeCompare(
        b.codigo_cliente_loja,
        'pt-BR',
        {
          numeric: true,
          sensitivity: 'base'
        }
      );

      if (clienteComparacao !== 0) {
        return clienteComparacao;
      }

      return a.numero_orcamento.localeCompare(b.numero_orcamento, 'pt-BR', {
        numeric: true,
        sensitivity: 'base'
      });
    });
}

async function buscarTodasLinhasOrcamentosHistorico(
  dataLimite: string,
  origemImportacao: string | null
) {
  const linhas: LinhaOrcamentoHistorico[] = [];
  let inicio = 0;

  while (true) {
    const fim = inicio + TAMANHO_PAGINA_SUPABASE - 1;

    let query = supabase
      .from('orcamentos_historico')
      .select(
        'id, cliente_id, codigo_cliente, codigo_cliente_loja, numero_orcamento, numero_it_completo, data_emissao, status, ramo, clientes(id, empresa, razao_social, nome_fantasia, estado, segmento)'
      )
      .in('status', ['A', 'B', 'C'])
      .gte('data_emissao', dataLimite);

    if (origemImportacao) {
      query = query.eq('origem_importacao', origemImportacao);
    }

    const { data, error } = await query
      .order('codigo_cliente_loja', { ascending: true })
      .order('numero_orcamento', { ascending: true })
      .order('numero_it_completo', { ascending: true })
      .range(inicio, fim);

    if (error) {
      throw error;
    }

    const pagina = (data || []) as LinhaOrcamentoHistorico[];
    linhas.push(...pagina);

    if (pagina.length < TAMANHO_PAGINA_SUPABASE) {
      break;
    }

    inicio += TAMANHO_PAGINA_SUPABASE;
  }

  return linhas;
}

async function buscarVendedoresAlcada() {
  const { data, error } = await supabase
    .from('profiles')
    .select('email,segmentos_permitidos,estados_permitidos')
    .eq('role', 'vendedor')
    .order('email', { ascending: true });

  if (error) {
    throw error;
  }

  return (data || []) as VendedorAlcada[];
}

async function buscarPrevisoesFechamento() {
  const { data, error } = await supabase
    .from('orcamentos_previsoes_fechamento')
    .select('codigo_cliente_loja,numero_orcamento,previsao_fechamento');

  if (error) {
    throw error;
  }

  return (data || []) as PrevisaoFechamento[];
}

function aplicarPrevisoesFechamento(
  orcamentos: OrcamentoAbertoResumo[],
  previsoes: PrevisaoFechamento[]
) {
  const previsoesPorOrcamento = new Map(
    previsoes.map((previsao) => [
      `${previsao.codigo_cliente_loja}|${previsao.numero_orcamento}`,
      previsao.previsao_fechamento
    ])
  );

  return orcamentos.map((orcamento) => ({
    ...orcamento,
    previsao_fechamento:
      previsoesPorOrcamento.get(orcamento.chave) || null
  }));
}

function vendedorAtendeOrcamento(
  vendedor: VendedorAlcada,
  orcamento: OrcamentoAbertoResumo
) {
  const estado = normalizarChave(orcamento.estado);
  const segmento = normalizarSegmentoAlcada(orcamento.segmento);
  const estados = (vendedor.estados_permitidos || []).map(normalizarChave);
  const segmentos = (vendedor.segmentos_permitidos || []).map(
    normalizarSegmentoAlcada
  );

  if (!estado) {
    return false;
  }

  const atendeEstado = estados.length === 0 || estados.includes(estado);
  const atendeSegmento =
    segmentos.length === 0 || (segmento !== '' && segmentos.includes(segmento));

  return atendeEstado && atendeSegmento;
}

function atribuirVendedores(
  orcamentos: OrcamentoAbertoResumo[],
  vendedores: VendedorAlcada[]
) {
  return orcamentos.map((orcamento) => ({
    ...orcamento,
    vendedores_email: vendedores
      .filter((vendedor) => vendedorAtendeOrcamento(vendedor, orcamento))
      .map((vendedor) => normalizarTexto(vendedor.email).toLowerCase())
      .filter(Boolean)
  }));
}

async function carregarOrcamentosAbertosDaBase(
  origemImportacao: string | null
) {
  const dataLimite = calcularDataLimiteHistoricoOrcamentos();
  const [linhas, vendedores, previsoes] = await Promise.all([
    buscarTodasLinhasOrcamentosHistorico(dataLimite, origemImportacao),
    buscarVendedoresAlcada(),
    buscarPrevisoesFechamento()
  ]);

  return aplicarPrevisoesFechamento(
    atribuirVendedores(
      agruparEFiltrarOrcamentosAbertos(linhas),
      vendedores
    ),
    previsoes
  );
}

function obterMensagemErro(error: unknown) {
  if (error instanceof Error) {
    return error.message;
  }

  if (
    typeof error === 'object' &&
    error !== null &&
    'message' in error &&
    typeof error.message === 'string'
  ) {
    return error.message;
  }

  return 'Não foi possível carregar os orçamentos em aberto.';
}

export function useOrcamentosAbertos(refreshKey = 0) {
  const [estado, setEstado] = useState<EstadoOrcamentosAbertos>(estadoInicial);
  const orcamentosRef = useRef<OrcamentoAbertoResumo[]>([]);

  useEffect(() => {
    orcamentosRef.current = estado.orcamentos;
  }, [estado.orcamentos]);

  const recarregar = useCallback(async () => {
    setEstado((estadoAtual) => ({
      ...estadoAtual,
      loading: true,
      error: null
    }));

    try {
      const origemImportacao = await buscarOrigemImportacaoOrcamentosAtual();
      const orcamentos = await carregarOrcamentosAbertosDaBase(
        origemImportacao
      );

      salvarCacheSessao(
        montarChaveCacheOrcamentosAbertos(origemImportacao),
        orcamentos
      );

      orcamentosRef.current = orcamentos;

      setEstado({
        orcamentos,
        loading: false,
        error: null
      });

      return orcamentos;
    } catch (error) {
      const mensagem = obterMensagemErro(error);

      setEstado((estadoAtual) => ({
        ...estadoAtual,
        loading: false,
        error: mensagem
      }));

      return orcamentosRef.current;
    }
  }, []);

  useEffect(() => {
    let cancelado = false;

    async function carregar() {
      setEstado((estadoAtual) => ({
        ...estadoAtual,
        loading: true,
        error: null
      }));

      try {
        const origemImportacao = await buscarOrigemImportacaoOrcamentosAtual();
        const cacheKey = montarChaveCacheOrcamentosAbertos(origemImportacao);

        if (refreshKey === 0) {
          const cache = lerCacheSessao<OrcamentoAbertoResumo[]>(
            cacheKey,
            CACHE_TTL_CURTO_MS
          );

          if (cache) {
            if (cancelado) {
              return;
            }

            orcamentosRef.current = cache;

            setEstado({
              orcamentos: cache,
              loading: false,
              error: null
            });

            return;
          }
        }

        const orcamentos = await carregarOrcamentosAbertosDaBase(
          origemImportacao
        );

        if (cancelado) {
          return;
        }

        salvarCacheSessao(
          cacheKey,
          orcamentos
        );

        orcamentosRef.current = orcamentos;

        setEstado({
          orcamentos,
          loading: false,
          error: null
        });
      } catch (error) {
        if (cancelado) {
          return;
        }

        setEstado((estadoAtual) => ({
          ...estadoAtual,
          loading: false,
          error: obterMensagemErro(error)
        }));
      }
    }

    carregar();

    return () => {
      cancelado = true;
    };
  }, [refreshKey]);

  const obterOrcamentosAtuais = useCallback(() => {
    return orcamentosRef.current;
  }, []);

  const salvarPrevisaoFechamento = useCallback(
    async (orcamento: OrcamentoAbertoResumo, mesAno: string) => {
      const valor = mesAno.trim();

      if (valor && !/^\d{4}-(0[1-9]|1[0-2])$/.test(valor)) {
        throw new Error('Informe um mês e ano válidos.');
      }

      const previsao = valor ? `${valor}-01` : null;
      const orcamentosAnteriores = orcamentosRef.current;
      const orcamentosAtualizados = orcamentosAnteriores.map((item) =>
        item.chave === orcamento.chave
          ? { ...item, previsao_fechamento: previsao }
          : item
      );

      orcamentosRef.current = orcamentosAtualizados;
      setEstado((estadoAtual) => ({
        ...estadoAtual,
        orcamentos: orcamentosAtualizados
      }));

      let error: { message?: string } | null = null;

      if (previsao) {
        const resultado = await supabase
          .from('orcamentos_previsoes_fechamento')
          .upsert(
            {
              codigo_cliente_loja: orcamento.codigo_cliente_loja,
              numero_orcamento: orcamento.numero_orcamento,
              previsao_fechamento: previsao,
              updated_at: new Date().toISOString()
            },
            { onConflict: 'codigo_cliente_loja,numero_orcamento' }
          );

        error = resultado.error;
      } else {
        const resultado = await supabase
          .from('orcamentos_previsoes_fechamento')
          .delete()
          .eq('codigo_cliente_loja', orcamento.codigo_cliente_loja)
          .eq('numero_orcamento', orcamento.numero_orcamento);

        error = resultado.error;
      }

      if (error) {
        orcamentosRef.current = orcamentosAnteriores;
        setEstado((estadoAtual) => ({
          ...estadoAtual,
          orcamentos: orcamentosAnteriores
        }));
        throw new Error(error.message || 'Não foi possível salvar a previsão.');
      }

      await recarregar();
    },
    [recarregar]
  );

  return {
    ...estado,
    total: estado.orcamentos.length,
    totalAbertos: estado.orcamentos.length,
    quantidade: estado.orcamentos.length,
    recarregar,
    salvarPrevisaoFechamento,
    obterOrcamentosAtuais
  };
}
