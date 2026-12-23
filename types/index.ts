import { StatusType } from '../utils/constants';

export interface Cliente {
  id: string;
  codigo_cliente?: string | null;
  empresa: string;
  razao_social?: string | null;
  nome_fantasia?: string | null;
  cnpj?: string | null;
  segmento?: string | null;
  cidade?: string | null;
  estado?: string | null;
  status: StatusType | string;
  comprou_ultimos_12_meses?: boolean | null;
  endereco?: string | null;
  observacoes?: string | null;
  observacoes_lembrete_titulo?: string | null;
  observacoes_lembrete_descricao?: string | null;
  observacoes_lembrete_equipamento?: string | null;
  observacoes_lembrete_codigo_maquina?: string | null;
  observacoes_lembrete_contato_nome?: string | null;
  observacoes_lembrete_contato_telefone?: string | null;
  observacoes_lembrete_contato_email?: string | null;
  observacoes_lembrete_em?: string | null;
  observacoes_lembrete_processando_em?: string | null;
  observacoes_lembrete_enviado_em?: string | null;
  observacoes_lembrete_responsavel_email?: string | null;
  latitude?: string | null;
  longitude?: string | null;
  telefone?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface ClienteHistoricoOcorrencia {
  id: string;
  cliente_id: string;
  descricao: string;
  criado_por?: string | null;
  criado_por_email?: string | null;
  created_at: string;
  updated_at: string;
}

export interface Contato {
  id: string;
  cliente_id: string;
  nome: string;
  cargo?: string | null;
  telefone?: string | null;
  email?: string | null;
  endereco_visita?: string | null;
  endereco_padrao?: boolean;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface EquipamentoCliente {
  id: string;
  cliente_id: string;
  modelo_maquina: string;
  fabricante?: string | null;
  codigo_maquina?: string | null;
  matrizes_ano?: number | null;
  capas_ano?: number | null;
  data_ultima_compra?: string | null;
  lembrete_em?: string | null;
  lembrete_processando_em?: string | null;
  lembrete_enviado_em?: string | null;
  lembrete_responsavel_email?: string | null;
  historico?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
}

export type TipoChamadoAssistencia =
  | 'afericao_fabricacao'
  | 'problema_peca_friese'
  | 'treinamento_operacional'
  | 'apoio_linha_cliente'
  | 'monitoramento_peca_teste';

export type StatusChamadoAssistencia =
  | 'aberto'
  | 'em_andamento'
  | 'aguardando_cliente'
  | 'concluido';

export interface AcaoChamadoAssistencia {
  id: string;
  chamado_id: string;
  descricao: string;
  responsavel_email: string;
  data_prevista?: string | null;
  criado_por: string;
  criado_por_email: string;
  alerta_enviado_em?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ChamadoAssistenciaTecnica {
  id: string;
  numero_chamado: string;
  cliente_id: string;
  tipo: TipoChamadoAssistencia;
  status: StatusChamadoAssistencia;
  titulo: string;
  solicitante_id: string;
  solicitante_email: string;
  responsavel_email?: string | null;
  data_prevista?: string | null;
  orcamento_numero?: string | null;
  item_numero?: string | null;
  dados: Record<string, string | boolean>;
  conclusao: Record<string, string | boolean>;
  observacoes?: string | null;
  concluido_em?: string | null;
  concluido_por?: string | null;
  concluido_por_email?: string | null;
  alerta_responsavel_enviado_em?: string | null;
  confirmacao_vendas_enviada_em?: string | null;
  created_at: string;
  updated_at: string;
  acoes?: AcaoChamadoAssistencia[];
  clientes?: {
    empresa: string;
    nome_fantasia?: string | null;
    codigo_cliente?: string | null;
  } | null;
}

export interface Ordenacao {
  coluna: keyof Cliente | 'cliente_nome';
  direcao: 'asc' | 'desc';
}

export type PerfilUsuario = 'admin' | 'vendedor' | 'tecnica' | 'pcp';

export interface Profile {
  id: string;
  email: string;
  role: PerfilUsuario;
  segmentos_permitidos: string[];
  estados_permitidos: string[];
  created_at?: string | null;
  updated_at?: string | null;
}

export interface MetaComercial {
  id: string;
  vendedor_email: string;
  ano: number;
  mes: number;
  valor_meta: number | string;
  criado_por?: string | null;
  atualizado_por?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
}

export type StatusOrcamentoCodigo = 'A' | 'B' | 'C';

export interface HistoricoOrcamento {
  id: string;
  cliente_id?: string | null;

  codigo_cliente: string;
  loja: string;
  codigo_cliente_loja: string;

  numero_it_completo: string;
  numero_orcamento: string;

  pedido_venda?: string | null;
  descricao_item?: string | null;
  quantidade_item?: number | null;

  data_fechamento?: string | null;

  status: StatusOrcamentoCodigo;
  status_descricao: string;
  cancelamento_solicitado?: boolean;
  motivo_cancelamento?: string | null;
  cancelamento_solicitado_em?: string | null;

  data_emissao: string;

  origem_importacao?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
}

export type AuditLogAcao =
  | 'insert'
  | 'update'
  | 'delete'
  | 'update_observacoes'
  | 'importacao_erp'
  | 'importacao_orcamentos'
  | string;

export interface AuditLog {
  id: string;
  created_at: string;
  user_id?: string | null;
  user_email?: string | null;
  tabela: string;
  registro_id?: string | null;
  cliente_id?: string | null;
  acao: AuditLogAcao;
  origem: string;
  valor_anterior?: Record<string, unknown> | null;
  valor_novo?: Record<string, unknown> | null;
  detalhes: Record<string, unknown>;
}
