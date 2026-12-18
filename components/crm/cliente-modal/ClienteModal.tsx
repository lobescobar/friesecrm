'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Cliente, Contato } from '../../../types';
import Button from '../../ui/Button';
import Modal from '../../ui/Modal';
import ContatosCliente from '../clientes/ContatosCliente';
import HistoricoCliente from '../historico/HistoricoCliente';
import ClienteDados from './ClienteDados';
import ClienteEquipamentos from './ClienteEquipamentos';
import ClienteModalNav, {
  ClienteModalSecao
} from './ClienteModalNav';
import ClienteObservacoes from './ClienteObservacoes';

type ClienteModalProps = {
  cliente: Cliente;
  contatos: Contato[];
  carregandoContatos: boolean;
  erroContatos?: string | null;
  historicoInicialAberto?: boolean;
  orcamentoHistoricoFoco?: string | null;
  secaoInicial?: ClienteModalSecao;
  onSecaoChange?: (secao: ClienteModalSecao) => void;
  onOrcamentoHistoricoChange?: (numeroOrcamento: string | null) => void;
  onAbrirChamado: (chamadoId: string) => void;
  isAdmin: boolean;
  usuarioId: string;
  usuarioEmail: string;
  onClose: () => void;
  onAtualizarCliente: (id: string, dados: Partial<Cliente>) => Promise<Cliente>;
  onAdicionarContato: (contato: {
    cliente_id: string;
    nome: string;
    cargo?: string;
    telefone?: string;
    email?: string;
    endereco_visita?: string;
    endereco_padrao?: boolean;
  }) => Promise<Contato | null>;
  onAtualizarContato: (
    id: string,
    dados: Partial<Contato>
  ) => Promise<Contato | null>;
  onExcluirContato: (id: string) => Promise<boolean>;
};

function obterNomePrincipal(cliente: Cliente) {
  return (
    cliente.nome_fantasia ||
    cliente.empresa ||
    cliente.razao_social ||
    'Cliente'
  );
}

function converterIsoParaDataHoraLocal(valor?: string | null) {
  if (!valor) return '';

  const data = new Date(valor);
  if (Number.isNaN(data.getTime())) return '';

  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  })
    .format(data)
    .replace(' ', 'T');
}

export default function ClienteModal({
  cliente,
  contatos,
  carregandoContatos,
  erroContatos,
  historicoInicialAberto = false,
  orcamentoHistoricoFoco = null,
  secaoInicial,
  onSecaoChange,
  onOrcamentoHistoricoChange,
  onAbrirChamado,
  isAdmin,
  usuarioId,
  usuarioEmail,
  onClose,
  onAtualizarCliente,
  onAdicionarContato,
  onAtualizarContato,
  onExcluirContato
}: ClienteModalProps) {
  const [lembreteTitulo, setLembreteTitulo] = useState(
    cliente.observacoes_lembrete_titulo || ''
  );
  const [lembreteDescricao, setLembreteDescricao] = useState(
    cliente.observacoes_lembrete_descricao || ''
  );
  const [lembreteEquipamento, setLembreteEquipamento] = useState(
    cliente.observacoes_lembrete_equipamento || ''
  );
  const [lembreteCodigoMaquina, setLembreteCodigoMaquina] = useState(
    cliente.observacoes_lembrete_codigo_maquina || ''
  );
  const [lembreteContatoNome, setLembreteContatoNome] = useState(
    cliente.observacoes_lembrete_contato_nome || ''
  );
  const [lembreteContatoTelefone, setLembreteContatoTelefone] = useState(
    cliente.observacoes_lembrete_contato_telefone || ''
  );
  const [lembreteContatoEmail, setLembreteContatoEmail] = useState(
    cliente.observacoes_lembrete_contato_email || ''
  );
  const [lembreteObservacoes, setLembreteObservacoes] = useState(
    converterIsoParaDataHoraLocal(cliente.observacoes_lembrete_em)
  );
  const [salvando, setSalvando] = useState(false);
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [secaoAtiva, setSecaoAtiva] = useState<ClienteModalSecao>(
    secaoInicial || (historicoInicialAberto ? 'historico' : 'dados')
  );
  const conteudoRef = useRef<HTMLDivElement>(null);
  const chaveScrollConteudo = useMemo(
    () => `cliente:${cliente.id}:secao:${secaoAtiva}`,
    [cliente.id, secaoAtiva]
  );

  useEffect(() => {
    if (!secaoInicial || secaoInicial === secaoAtiva) {
      return undefined;
    }

    const timeoutId = window.setTimeout(() => {
      setSecaoAtiva(secaoInicial);
    }, 0);

    return () => window.clearTimeout(timeoutId);
  }, [secaoInicial, secaoAtiva]);

  useEffect(() => {
    const elemento = conteudoRef.current;

    if (!elemento || typeof window === 'undefined') {
      return;
    }

    const valorSalvo = window.sessionStorage.getItem(
      `friese-crm:scroll:${chaveScrollConteudo}`
    );
    const scrollTop = Number(valorSalvo);

    window.setTimeout(() => {
      if (Number.isFinite(scrollTop) && scrollTop > 0) {
        elemento.scrollTop = scrollTop;
      } else {
        elemento.scrollTop = 0;
      }
    }, 0);
  }, [chaveScrollConteudo]);

  const salvarScrollConteudo = () => {
    const elemento = conteudoRef.current;

    if (!elemento || typeof window === 'undefined') {
      return;
    }

    window.sessionStorage.setItem(
      `friese-crm:scroll:${chaveScrollConteudo}`,
      String(elemento.scrollTop)
    );
  };

  const lembreteOriginal = converterIsoParaDataHoraLocal(
    cliente.observacoes_lembrete_em
  );
  const lembreteDescricaoOriginal =
    cliente.observacoes_lembrete_descricao || '';
  const lembreteAlterado =
    lembreteObservacoes !== lembreteOriginal ||
    lembreteTitulo !== (cliente.observacoes_lembrete_titulo || '') ||
    lembreteDescricao !== lembreteDescricaoOriginal ||
    lembreteEquipamento !== (cliente.observacoes_lembrete_equipamento || '') ||
    lembreteCodigoMaquina !== (cliente.observacoes_lembrete_codigo_maquina || '') ||
    lembreteContatoNome !== (cliente.observacoes_lembrete_contato_nome || '') ||
    lembreteContatoTelefone !== (cliente.observacoes_lembrete_contato_telefone || '') ||
    lembreteContatoEmail !== (cliente.observacoes_lembrete_contato_email || '');
  const alterado = lembreteAlterado;

  const contatoEnderecoPadrao = useMemo(
    () =>
      contatos.find(
        (contato) =>
          Boolean(contato.endereco_padrao) &&
          Boolean(contato.endereco_visita?.trim())
      ) || null,
    [contatos]
  );


  const alterarSecaoAtiva = (secao: ClienteModalSecao) => {
    setSecaoAtiva(secao);
    onSecaoChange?.(secao);
  };

  const salvar = async () => {
    if (
      lembreteObservacoes &&
      Number.isNaN(new Date(lembreteObservacoes).getTime())
    ) {
      setMensagem('Informe uma data e hora válidas para o lembrete.');
      return;
    }

    if (lembreteObservacoes && !lembreteDescricao.trim()) {
      setMensagem('Informe a descrição do lembrete.');
      return;
    }

    if (lembreteObservacoes && !lembreteTitulo.trim()) {
      setMensagem('Informe o título do lembrete.');
      return;
    }

    const temDetalhesLembrete = [
      lembreteTitulo,
      lembreteDescricao,
      lembreteEquipamento,
      lembreteCodigoMaquina,
      lembreteContatoNome,
      lembreteContatoTelefone,
      lembreteContatoEmail
    ].some((valor) => valor.trim());

    if (temDetalhesLembrete && !lembreteObservacoes) {
      setMensagem('Informe a data e hora do lembrete.');
      return;
    }

    if (
      lembreteContatoEmail.trim() &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(lembreteContatoEmail.trim())
    ) {
      setMensagem('Informe um e-mail válido para o contato.');
      return;
    }

    setSalvando(true);
    setMensagem(null);

    try {
      await onAtualizarCliente(cliente.id, {
        observacoes_lembrete_titulo: lembreteTitulo.trim() || null,
        observacoes_lembrete_descricao:
          lembreteDescricao.trim() || null,
        observacoes_lembrete_equipamento:
          lembreteEquipamento.trim() || null,
        observacoes_lembrete_codigo_maquina:
          lembreteCodigoMaquina.trim() || null,
        observacoes_lembrete_contato_nome:
          lembreteContatoNome.trim() || null,
        observacoes_lembrete_contato_telefone:
          lembreteContatoTelefone.trim() || null,
        observacoes_lembrete_contato_email:
          lembreteContatoEmail.trim().toLowerCase() || null,
        observacoes_lembrete_em: lembreteObservacoes
          ? new Date(lembreteObservacoes).toISOString()
          : null
      });

      setMensagem('Alterações salvas com sucesso.');
    } catch (error) {
      const erro =
        error instanceof Error
          ? error.message
          : 'Não foi possível salvar as alterações.';
      setMensagem(erro);
    } finally {
      setSalvando(false);
    }
  };

  const renderizarConteudo = () => {
    if (secaoAtiva === 'dados') {
      return (
        <ClienteDados
          cliente={cliente}
          status={cliente.status || 'Inativo'}
          contatoEnderecoPadrao={contatoEnderecoPadrao}
        />
      );
    }

    if (secaoAtiva === 'contatos') {
      return (
        <ContatosCliente
          clienteId={cliente.id}
          contatos={contatos}
          carregando={carregandoContatos}
          erro={erroContatos}
          onAdicionar={onAdicionarContato}
          onAtualizar={onAtualizarContato}
          onExcluir={onExcluirContato}
        />
      );
    }

    if (secaoAtiva === 'historico') {
      return (
        <HistoricoCliente
          clienteId={cliente.id}
          aberto
          clienteSegmento={cliente.segmento}
          orcamentoFocoInicial={orcamentoHistoricoFoco}
          onOrcamentoDetalheChange={onOrcamentoHistoricoChange}
        />
      );
    }

    if (secaoAtiva === 'chamado-equipamentos') {
      return <ClienteEquipamentos clienteId={cliente.id} />;
    }

    return (
      <ClienteObservacoes
        clienteId={cliente.id}
        isAdmin={isAdmin}
        usuarioId={usuarioId}
        usuarioEmail={usuarioEmail}
        lembreteTitulo={lembreteTitulo}
        lembreteDescricao={lembreteDescricao}
        lembreteEquipamento={lembreteEquipamento}
        lembreteCodigoMaquina={lembreteCodigoMaquina}
        lembreteContatoNome={lembreteContatoNome}
        lembreteContatoTelefone={lembreteContatoTelefone}
        lembreteContatoEmail={lembreteContatoEmail}
        lembreteEm={lembreteObservacoes}
        lembreteEnviadoEm={
          lembreteAlterado ? null : cliente.observacoes_lembrete_enviado_em
        }
        onLembreteTituloChange={setLembreteTitulo}
        onLembreteDescricaoChange={setLembreteDescricao}
        onLembreteEquipamentoChange={setLembreteEquipamento}
        onLembreteCodigoMaquinaChange={setLembreteCodigoMaquina}
        onLembreteContatoNomeChange={setLembreteContatoNome}
        onLembreteContatoTelefoneChange={setLembreteContatoTelefone}
        onLembreteContatoEmailChange={setLembreteContatoEmail}
        onLembreteChange={setLembreteObservacoes}
        onAbrirChamado={onAbrirChamado}
      />
    );
  };

  return (
    <Modal
      title={obterNomePrincipal(cliente)}
      onClose={onClose}
      scrollKey={`cliente:${cliente.id}:modal`}
      bloquearFechamento={alterado && !salvando}
      footer={
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="text-sm text-slate-500">
            {mensagem
              ? mensagem
              : alterado
                ? 'Existem alterações não salvas.'
                : 'Dados atualizados.'}
          </div>

          <div className="flex gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={onClose}
            >
              Fechar
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={salvar}
              disabled={!alterado}
              loading={salvando}
              loadingText="Salvando..."
            >
              Salvar alterações
            </Button>
          </div>
        </div>
      }
    >
      <div className="grid min-h-[520px] gap-4 lg:grid-cols-[220px_1fr]">
        <ClienteModalNav secaoAtiva={secaoAtiva} onChange={alterarSecaoAtiva} />

        <div
          ref={conteudoRef}
          className="min-w-0 rounded-3xl border border-slate-200 bg-slate-50/70 p-3 sm:p-4 lg:max-h-[68vh] lg:overflow-y-auto"
          onScroll={salvarScrollConteudo}
        >
          {renderizarConteudo()}
        </div>
      </div>
    </Modal>
  );
}
















