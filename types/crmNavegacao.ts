import type { ClienteModalSecao } from '../components/crm/cliente-modal/ClienteModalNav';

export type EstadoNavegacaoCRM = {
  cliente: string | null;
  aba: ClienteModalSecao;
  orcamento: string | null;
};

export type AtualizacaoParametros = {
  cliente?: string | null;
  aba?: ClienteModalSecao | null;
  orcamento?: string | null;
};

export type AreaCRM =
  | 'funil'
  | 'orcamentos'
  | 'clientes'
  | 'mapa'
  | 'assistencia'
  | 'pcp'
  | 'administracao'
  | 'auditoria';

export type AreaNavegacaoCRM = {
  id: AreaCRM;
  titulo: string;
  adminOnly?: boolean;
};
