import type {
  StatusChamadoAssistencia,
  TipoChamadoAssistencia
} from '../types';

export type CampoChamado = {
  chave: string;
  rotulo: string;
  tipo?: 'text' | 'textarea' | 'date' | 'datetime-local' | 'select';
  obrigatorio?: boolean;
  placeholder?: string;
  opcoes?: Array<{ valor: string; rotulo: string }>;
};

export const TIPOS_CHAMADO: Array<{
  valor: TipoChamadoAssistencia;
  rotulo: string;
  resumo: string;
  campos: CampoChamado[];
  camposConclusao: CampoChamado[];
}> = [
  {
    valor: 'afericao_fabricacao',
    rotulo: 'Aferição para fabricação',
    resumo: 'Coleta e validação de medidas para liberar a fabricação.',
    campos: [
      { chave: 'desenho_generico', rotulo: 'Desenho genérico', obrigatorio: true },
      {
        chave: 'medidas_aferir',
        rotulo: 'Medidas que precisam ser aferidas',
        tipo: 'textarea',
        obrigatorio: true
      },
      {
        chave: 'responsavel_coleta',
        rotulo: 'Responsável pela coleta',
        obrigatorio: true
      }
    ],
    camposConclusao: [
      {
        chave: 'medidas_validadas',
        rotulo: 'Medidas validadas pela Engenharia',
        tipo: 'textarea',
        obrigatorio: true
      },
      {
        chave: 'desenho_liberado',
        rotulo: 'Desenho liberado para fabricação',
        obrigatorio: true,
        placeholder: 'Código, revisão ou link do desenho'
      }
    ]
  },
  {
    valor: 'problema_peca_friese',
    rotulo: 'Problema em peça Friese',
    resumo: 'Diagnóstico de falha, impacto e solução aplicada à peça.',
    campos: [
      { chave: 'peca', rotulo: 'Peça', obrigatorio: true },
      { chave: 'pedido_lote', rotulo: 'Pedido ou lote' },
      { chave: 'sintoma', rotulo: 'Sintoma', tipo: 'textarea', obrigatorio: true },
      { chave: 'tempo_uso', rotulo: 'Tempo de uso' },
      {
        chave: 'impacto_producao',
        rotulo: 'Impacto na produção',
        tipo: 'textarea',
        obrigatorio: true
      },
      {
        chave: 'evidencias',
        rotulo: 'Evidências',
        tipo: 'textarea',
        placeholder: 'Descreva ou informe links para fotos, vídeos e documentos.'
      }
    ],
    camposConclusao: [
      { chave: 'diagnostico', rotulo: 'Diagnóstico', tipo: 'textarea', obrigatorio: true },
      {
        chave: 'solucao_aplicada',
        rotulo: 'Solução aplicada',
        tipo: 'textarea',
        obrigatorio: true
      },
      { chave: 'resultado', rotulo: 'Resultado', tipo: 'textarea', obrigatorio: true },
      {
        chave: 'reposicao_garantia',
        rotulo: 'Reposição ou garantia pendente',
        tipo: 'select',
        obrigatorio: true,
        opcoes: [
          { valor: 'nao', rotulo: 'Não' },
          { valor: 'sim', rotulo: 'Sim' }
        ]
      },
      { chave: 'responsavel_pendencia', rotulo: 'Responsável pela pendência' },
      { chave: 'prazo_pendencia', rotulo: 'Prazo da pendência', tipo: 'date' }
    ]
  },
  {
    valor: 'treinamento_operacional',
    rotulo: 'Treinamento operacional',
    resumo: 'Planejamento e registro do treinamento realizado no cliente.',
    campos: [
      { chave: 'equipamento', rotulo: 'Equipamento', obrigatorio: true },
      { chave: 'unidade', rotulo: 'Unidade', obrigatorio: true },
      { chave: 'objetivo', rotulo: 'Objetivo', tipo: 'textarea', obrigatorio: true },
      { chave: 'publico', rotulo: 'Público', obrigatorio: true },
      { chave: 'data_treinamento', rotulo: 'Data', tipo: 'date', obrigatorio: true },
      { chave: 'instrutor', rotulo: 'Instrutor', obrigatorio: true }
    ],
    camposConclusao: [
      {
        chave: 'participantes',
        rotulo: 'Participantes',
        tipo: 'textarea',
        obrigatorio: true
      },
      {
        chave: 'orientacoes_pendencias',
        rotulo: 'Orientações ou pendências para o cliente',
        tipo: 'textarea'
      }
    ]
  },
  {
    valor: 'apoio_linha_cliente',
    rotulo: 'Apoio em problema na linha do cliente',
    resumo: 'Acompanhamento técnico de uma ocorrência na linha do cliente.',
    campos: [
      { chave: 'etapa_linha', rotulo: 'Etapa da linha afetada', obrigatorio: true },
      { chave: 'sintoma', rotulo: 'Sintoma', tipo: 'textarea', obrigatorio: true },
      {
        chave: 'impacto_producao',
        rotulo: 'Impacto na produção',
        tipo: 'textarea',
        obrigatorio: true
      },
      {
        chave: 'verificacoes_realizadas',
        rotulo: 'Verificações realizadas',
        tipo: 'textarea',
        obrigatorio: true
      },
      {
        chave: 'orientacoes_dadas',
        rotulo: 'Orientações dadas',
        tipo: 'textarea',
        obrigatorio: true
      }
    ],
    camposConclusao: [
      {
        chave: 'resultado_apoio',
        rotulo: 'Resultado do apoio',
        tipo: 'textarea',
        obrigatorio: true
      },
      {
        chave: 'responsavel_acao_pendente',
        rotulo: 'Responsável por eventual ação pendente'
      }
    ]
  },
  {
    valor: 'monitoramento_peca_teste',
    rotulo: 'Monitoramento de peça em teste',
    resumo: 'Acompanhamento de desempenho e decisão sobre uma peça em teste.',
    campos: [
      { chave: 'peca_versao', rotulo: 'Peça e versão', obrigatorio: true },
      { chave: 'data_instalacao', rotulo: 'Data de instalação', tipo: 'date', obrigatorio: true },
      {
        chave: 'condicoes_operacao',
        rotulo: 'Condições de operação',
        tipo: 'textarea',
        obrigatorio: true
      },
      {
        chave: 'criterio_avaliacao',
        rotulo: 'Critério de avaliação',
        tipo: 'textarea',
        obrigatorio: true
      },
      {
        chave: 'datas_acompanhamento',
        rotulo: 'Datas de acompanhamento',
        tipo: 'textarea',
        obrigatorio: true
      }
    ],
    camposConclusao: [
      {
        chave: 'resultado_teste',
        rotulo: 'Resultado do teste',
        tipo: 'textarea',
        obrigatorio: true
      },
      {
        chave: 'decisao',
        rotulo: 'Decisão sobre a peça',
        tipo: 'select',
        obrigatorio: true,
        opcoes: [
          { valor: 'aprovar', rotulo: 'Aprovar' },
          { valor: 'ajustar', rotulo: 'Ajustar' },
          { valor: 'repetir_teste', rotulo: 'Repetir o teste' }
        ]
      }
    ]
  }
];

export const STATUS_CHAMADO: Array<{
  valor: StatusChamadoAssistencia;
  rotulo: string;
}> = [
  { valor: 'aberto', rotulo: 'Aberto' },
  { valor: 'em_andamento', rotulo: 'Em andamento' },
  { valor: 'aguardando_cliente', rotulo: 'Aguardando cliente' },
  { valor: 'concluido', rotulo: 'Concluído' }
];

export function obterTipoChamado(tipo: TipoChamadoAssistencia) {
  return TIPOS_CHAMADO.find((item) => item.valor === tipo) || TIPOS_CHAMADO[0];
}

export function classesStatus(status: StatusChamadoAssistencia) {
  if (status === 'concluido') return 'border-green-200 bg-green-50 text-green-800';
  if (status === 'em_andamento') return 'border-blue-200 bg-blue-50 text-blue-800';
  if (status === 'aguardando_cliente') return 'border-amber-200 bg-amber-50 text-amber-900';
  return 'border-slate-200 bg-slate-100 text-slate-700';
}

export function obterRotuloStatus(status: StatusChamadoAssistencia) {
  return STATUS_CHAMADO.find((item) => item.valor === status)?.rotulo || status;
}
