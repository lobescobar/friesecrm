import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { registrarAuditoriaImportacao } from './auditoria';
import { Cliente } from '../types';
import {
  ClienteImportacao,
  ResumoImportacaoERP,
  ResultadoImportacaoERP
} from '../types/importacaoERP';
import { lotes } from '../utils/importacaoERP';

export async function buscarClientesExistentesERP(
  codigos: string[],
  clienteSupabase: SupabaseClient = supabase
) {
  const existentes = new Map<
    string,
    Pick<Cliente, 'codigo_cliente' | 'segmento' | 'status'>
  >();

  for (const lote of lotes(codigos, 500)) {
    const { data, error } = await clienteSupabase
      .from('clientes')
      .select('codigo_cliente, segmento, status')
      .in('codigo_cliente', lote);

    if (error) {
      throw error;
    }

    (data || []).forEach((item) => {
      const codigo = String(item.codigo_cliente || '');

      if (codigo) {
        existentes.set(codigo, {
          codigo_cliente: codigo,
          segmento: item.segmento || null,
          status:
            item.status === 'Ativo' || item.status === 'Inativo'
              ? item.status
              : 'Inativo'
        });
      }
    });
  }

  return existentes;
}

export async function buscarCodigosExistentesERP(
  codigos: string[],
  clienteSupabase: SupabaseClient = supabase
) {
  return new Set(
    (await buscarClientesExistentesERP(codigos, clienteSupabase)).keys()
  );
}

export function preservarDadosManuaisClienteERP(
  cliente: ClienteImportacao,
  clienteAtualBanco?: Pick<Cliente, 'codigo_cliente' | 'segmento' | 'status'>
): ClienteImportacao {
  return {
    ...cliente,
    segmento: cliente.segmento || clienteAtualBanco?.segmento || null,
    status:
      clienteAtualBanco?.status === 'Ativo' ||
      clienteAtualBanco?.status === 'Inativo'
        ? clienteAtualBanco.status
        : 'Inativo'
  };
}

export type ResultadoImportacaoClientesERP = ResultadoImportacaoERP & {
  validos: number;
  lotes: number;
  resumo: ResumoImportacaoERP;
};

export async function importarClientesProcessadosERP(
  params: {
    clientes: ClienteImportacao[];
    resumo: ResumoImportacaoERP;
    arquivoNome: string;
  },
  clienteSupabase: SupabaseClient = supabase
): Promise<ResultadoImportacaoClientesERP> {
  const clientesExistentes = await buscarClientesExistentesERP(
    params.clientes.map((cliente) => cliente.codigo_cliente),
    clienteSupabase
  );
  const codigosExistentes = new Set(clientesExistentes.keys());
  const clientesNormalizados = params.clientes.map((cliente) =>
    preservarDadosManuaisClienteERP(
      cliente,
      clientesExistentes.get(cliente.codigo_cliente)
    )
  );
  const lotesImportacao = lotes(clientesNormalizados, 50);
  let inseridos = 0;
  let atualizados = 0;
  let ignoradosComErro = 0;
  let primeiraMensagemErro = '';

  for (const loteAtual of lotesImportacao) {
    const { error } = await clienteSupabase.from('clientes').upsert(loteAtual, {
      onConflict: 'codigo_cliente',
      ignoreDuplicates: false
    });

    if (!error) {
      loteAtual.forEach((cliente) => {
        if (codigosExistentes.has(cliente.codigo_cliente)) atualizados++;
        else inseridos++;
      });
      continue;
    }

    for (const cliente of loteAtual) {
      const { error: erroIndividual } = await clienteSupabase
        .from('clientes')
        .upsert(cliente, {
          onConflict: 'codigo_cliente',
          ignoreDuplicates: false
        });

      if (erroIndividual) {
        ignoradosComErro++;
        primeiraMensagemErro ||= erroIndividual.message;
      } else if (codigosExistentes.has(cliente.codigo_cliente)) {
        atualizados++;
      } else {
        inseridos++;
      }
    }
  }

  const resumo = {
    ...params.resumo,
    inseridosPrevistos: clientesNormalizados.filter(
      (cliente) => !codigosExistentes.has(cliente.codigo_cliente)
    ).length,
    atualizadosPrevistos: clientesNormalizados.filter((cliente) =>
      codigosExistentes.has(cliente.codigo_cliente)
    ).length
  };
  const resultado = {
    inseridos,
    atualizados,
    ignoradosComErro,
    primeiraMensagemErro,
    validos: clientesNormalizados.length,
    lotes: lotesImportacao.length,
    resumo
  };

  await registrarAuditoriaImportacao(
    {
      tabela: 'clientes',
      acao: 'importacao_erp',
      arquivoNome: params.arquivoNome,
      resultado
    },
    clienteSupabase
  );

  return resultado;
}
