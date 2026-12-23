'use client';

import { useEffect, useMemo, useState } from 'react';
import { useChamadosAssistencia } from '../../../hooks/useChamadosAssistencia';
import { supabase } from '../../../lib/supabase';
import type {
  ChamadoAssistenciaTecnica,
  Cliente,
  StatusChamadoAssistencia,
  TipoChamadoAssistencia
} from '../../../types';
import {
  STATUS_CHAMADO,
  TIPOS_CHAMADO,
  CampoChamado,
  obterRotuloStatus,
  obterTipoChamado
} from '../../../utils/assistenciaTecnica';
import { normalizarTexto, somenteNumeros } from '../../../utils/formatters';
import Button from '../../ui/Button';
import EmptyState from '../../ui/EmptyState';
import LoadingSpinner from '../../ui/LoadingSpinner';
import Modal from '../../ui/Modal';

type Props = {
  clientes: Cliente[];
  usuarioId: string;
  usuarioEmail: string;
  chamadoInicialId?: string | null;
  onChamadoInicialConsumido?: () => void;
};

type Formulario = {
  cliente_id: string;
  tipo: TipoChamadoAssistencia;
  status: StatusChamadoAssistencia;
  titulo: string;
  responsavel_email: string;
  data_prevista: string;
  orcamento_numero: string;
  item_numero: string;
  dados: Record<string, string | boolean>;
  conclusao: Record<string, string | boolean>;
  observacoes: string;
};

const formularioVazio: Formulario = {
  cliente_id: '',
  tipo: 'afericao_fabricacao',
  status: 'aberto',
  titulo: '',
  responsavel_email: '',
  data_prevista: '',
  orcamento_numero: '',
  item_numero: '',
  dados: {},
  conclusao: {},
  observacoes: ''
};

function converterIsoParaLocal(valor?: string | null) {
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

function formatarDataHora(valor?: string | null) {
  if (!valor) return 'Sem prazo';
  const data = new Date(valor);
  if (Number.isNaN(data.getTime())) return valor;
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    dateStyle: 'short',
    timeStyle: 'short'
  }).format(data);
}

function montarFormulario(chamado: ChamadoAssistenciaTecnica): Formulario {
  return {
    cliente_id: chamado.cliente_id,
    tipo: chamado.tipo,
    status: chamado.status,
    titulo: chamado.titulo,
    responsavel_email: chamado.responsavel_email || '',
    data_prevista: converterIsoParaLocal(chamado.data_prevista),
    orcamento_numero: chamado.orcamento_numero || '',
    item_numero: chamado.item_numero || '',
    dados: chamado.dados || {},
    conclusao: chamado.conclusao || {},
    observacoes: chamado.observacoes || ''
  };
}

function CampoFormulario({
  campo,
  valor,
  desabilitado,
  onChange
}: {
  campo: CampoChamado;
  valor: string | boolean | undefined;
  desabilitado?: boolean;
  onChange: (valor: string) => void;
}) {
  const classe =
    'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 disabled:bg-slate-100';

  return (
    <label className={campo.tipo === 'textarea' ? 'block sm:col-span-2' : 'block'}>
      <span className="mb-1 block text-[11px] font-bold uppercase text-slate-500">
        {campo.rotulo}{campo.obrigatorio ? ' *' : ''}
      </span>
      {campo.tipo === 'textarea' ? (
        <textarea
          rows={3}
          value={String(valor || '')}
          onChange={(event) => onChange(event.target.value)}
          placeholder={campo.placeholder}
          disabled={desabilitado}
          className={`${classe} resize-y`}
        />
      ) : campo.tipo === 'select' ? (
        <select
          value={String(valor || '')}
          onChange={(event) => onChange(event.target.value)}
          disabled={desabilitado}
          className={classe}
        >
          <option value="">Selecione</option>
          {campo.opcoes?.map((opcao) => (
            <option key={opcao.valor} value={opcao.valor}>
              {opcao.rotulo}
            </option>
          ))}
        </select>
      ) : (
        <input
          type={campo.tipo || 'text'}
          value={String(valor || '')}
          onChange={(event) => onChange(event.target.value)}
          placeholder={campo.placeholder}
          disabled={desabilitado}
          className={classe}
        />
      )}
    </label>
  );
}

function clienteDoChamado(chamado: ChamadoAssistenciaTecnica) {
  return chamado.clientes?.nome_fantasia || chamado.clientes?.empresa || 'Cliente';
}

function classesStatus(status: StatusChamadoAssistencia) {
  if (status === 'concluido') return 'border-green-200 bg-green-50 text-green-800';
  if (status === 'em_andamento') return 'border-blue-200 bg-blue-50 text-blue-800';
  if (status === 'aguardando_cliente') return 'border-amber-200 bg-amber-50 text-amber-900';
  return 'border-slate-200 bg-slate-100 text-slate-700';
}

function TabelaChamados({
  chamados,
  historico = false,
  onAbrir
}: {
  chamados: ChamadoAssistenciaTecnica[];
  historico?: boolean;
  onAbrir: (chamado: ChamadoAssistenciaTecnica) => void;
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-slate-200">
      <div className="hidden grid-cols-[minmax(220px,1.5fr)_minmax(180px,1fr)_180px_160px_110px] gap-4 bg-slate-50 px-4 py-3 text-xs font-bold uppercase text-slate-500 lg:grid">
        <span>Chamado</span>
        <span>Cliente</span>
        <span>Responsável</span>
        <span>{historico ? 'Concluído em' : 'Prazo'}</span>
        <span>Status</span>
      </div>
      {chamados.map((chamado) => (
        <button
          key={chamado.id}
          type="button"
          onClick={() => onAbrir(chamado)}
          className="grid w-full grid-cols-1 gap-2 border-t border-slate-100 px-4 py-4 text-left transition first:border-t-0 hover:bg-slate-50 lg:grid-cols-[minmax(220px,1.5fr)_minmax(180px,1fr)_180px_160px_110px] lg:items-center lg:gap-4"
        >
          <span>
            <strong className="block text-sm text-slate-950">
              {chamado.numero_chamado}
            </strong>
            <span className="block truncate text-sm text-slate-700">
              {chamado.titulo}
            </span>
            <small className="text-slate-500">
              {obterTipoChamado(chamado.tipo).rotulo}
            </small>
          </span>
          <span className="text-sm text-slate-700">
            {clienteDoChamado(chamado)}
          </span>
          <span className="truncate text-sm text-slate-600">
            {chamado.responsavel_email || 'Não atribuído'}
          </span>
          <span className="text-sm text-slate-600">
            {formatarDataHora(
              historico ? chamado.concluido_em : chamado.data_prevista
            )}
          </span>
          <span
            className={`w-fit rounded-full border px-2 py-1 text-xs font-bold ${classesStatus(chamado.status)}`}
          >
            {obterRotuloStatus(chamado.status)}
          </span>
        </button>
      ))}
    </div>
  );
}

export default function AssistenciaTecnica({
  clientes,
  usuarioId,
  usuarioEmail,
  chamadoInicialId = null,
  onChamadoInicialConsumido
}: Props) {
  const {
    chamados,
    carregando,
    salvando,
    erro,
    criar,
    atualizar,
    adicionarAcao,
    concluir
  } = useChamadosAssistencia(usuarioId, usuarioEmail);
  const [modalAberto, setModalAberto] = useState(false);
  const [chamadoSelecionado, setChamadoSelecionado] =
    useState<ChamadoAssistenciaTecnica | null>(null);
  const [formulario, setFormulario] = useState<Formulario>(formularioVazio);
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [filtroStatus, setFiltroStatus] = useState('ativos');
  const [filtroTipo, setFiltroTipo] = useState('todos');
  const [busca, setBusca] = useState('');
  const [buscaClienteNome, setBuscaClienteNome] = useState('');
  const [buscaClienteCodigo, setBuscaClienteCodigo] = useState('');
  const [emailsResponsaveis, setEmailsResponsaveis] = useState<string[]>([]);
  const [responsaveisCarregados, setResponsaveisCarregados] = useState(false);
  const [criandoNovaAcao, setCriandoNovaAcao] = useState(false);

  useEffect(() => {
    if (!modalAberto || responsaveisCarregados) return;

    let cancelado = false;

    async function carregarResponsaveis() {
      try {
        const { data: sessao } = await supabase.auth.getSession();
        const token = sessao.session?.access_token;

        if (!token) return;

        const resposta = await fetch('/api/assistencia/responsaveis', {
          headers: { Authorization: `Bearer ${token}` }
        });
        const resultado = (await resposta.json()) as {
          emails?: string[];
          error?: string;
        };

        if (!resposta.ok) {
          throw new Error(resultado.error || 'Falha ao carregar responsáveis.');
        }

        if (!cancelado) {
          setEmailsResponsaveis(resultado.emails || []);
        }
      } catch (error) {
        console.error('Erro ao carregar responsáveis do CRM:', error);
      } finally {
        if (!cancelado) {
          setResponsaveisCarregados(true);
        }
      }
    }

    void carregarResponsaveis();

    return () => {
      cancelado = true;
    };
  }, [modalAberto, responsaveisCarregados]);

  useEffect(() => {
    if (!chamadoInicialId || carregando) return;

    const timeoutId = window.setTimeout(() => {
      const chamado = chamados.find((item) => item.id === chamadoInicialId);
      if (chamado) {
        setChamadoSelecionado(chamado);
        setFormulario(montarFormulario(chamado));
        setBuscaClienteNome('');
        setBuscaClienteCodigo('');
        setCriandoNovaAcao(false);
        setMensagem(null);
        setModalAberto(true);
      }

      onChamadoInicialConsumido?.();
    }, 0);

    return () => window.clearTimeout(timeoutId);
  }, [
    carregando,
    chamadoInicialId,
    chamados,
    onChamadoInicialConsumido
  ]);

  const tipoAtual = obterTipoChamado(formulario.tipo);
  const somenteLeitura = chamadoSelecionado?.status === 'concluido';
  const acoesOrdenadas = useMemo(
    () =>
      [...(chamadoSelecionado?.acoes || [])].sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      ),
    [chamadoSelecionado?.acoes]
  );

  const clientesOrdenados = useMemo(
    () =>
      [...clientes].sort((a, b) =>
        (a.nome_fantasia || a.empresa).localeCompare(
          b.nome_fantasia || b.empresa,
          'pt-BR'
        )
      ),
    [clientes]
  );

  const clienteSelecionadoFormulario = useMemo(
    () =>
      clientes.find((cliente) => cliente.id === formulario.cliente_id) || null,
    [clientes, formulario.cliente_id]
  );

  const clientesEncontrados = useMemo(() => {
    const buscaTexto = normalizarTexto(buscaClienteNome);
    const buscaTextoNumeros = somenteNumeros(buscaClienteNome);
    const buscaCodigoNormalizada = normalizarTexto(buscaClienteCodigo);

    if (!buscaTexto && !buscaCodigoNormalizada) {
      return [];
    }

    return clientesOrdenados.filter((cliente) => {
      const cnpjNumeros = somenteNumeros(cliente.cnpj);
      const camposBusca = [
        cliente.empresa,
        cliente.razao_social,
        cliente.nome_fantasia,
        cliente.cnpj,
        cliente.codigo_cliente,
        cliente.cidade,
        cliente.estado
      ]
        .map(normalizarTexto)
        .join(' ');

      const passaNome =
        !buscaTexto ||
        camposBusca.includes(buscaTexto) ||
        (!!buscaTextoNumeros && cnpjNumeros.includes(buscaTextoNumeros));
      const passaCodigo =
        !buscaCodigoNormalizada ||
        normalizarTexto(cliente.codigo_cliente).includes(buscaCodigoNormalizada);

      return passaNome && passaCodigo;
    });
  }, [
    buscaClienteCodigo,
    buscaClienteNome,
    clientesOrdenados
  ]);

  const chamadosFiltrados = useMemo(() => {
    const termo = busca.trim().toLocaleLowerCase('pt-BR');
    return chamados.filter((chamado) => {
      if (filtroStatus === 'ativos' && chamado.status === 'concluido') return false;
      if (filtroStatus !== 'ativos' && filtroStatus !== 'todos' && chamado.status !== filtroStatus) return false;
      if (filtroTipo !== 'todos' && chamado.tipo !== filtroTipo) return false;
      if (!termo) return true;

      return [
        chamado.numero_chamado,
        chamado.titulo,
        clienteDoChamado(chamado),
        chamado.orcamento_numero,
        chamado.responsavel_email
      ].some((valor) => valor?.toLocaleLowerCase('pt-BR').includes(termo));
    });
  }, [busca, chamados, filtroStatus, filtroTipo]);

  const chamadosConcluidos = useMemo(() => {
    const termo = busca.trim().toLocaleLowerCase('pt-BR');

    return chamados
      .filter((chamado) => {
        if (chamado.status !== 'concluido') return false;
        if (filtroTipo !== 'todos' && chamado.tipo !== filtroTipo) return false;
        if (!termo) return true;

        return [
          chamado.numero_chamado,
          chamado.titulo,
          clienteDoChamado(chamado),
          chamado.orcamento_numero,
          chamado.responsavel_email
        ].some((valor) => valor?.toLocaleLowerCase('pt-BR').includes(termo));
      })
      .sort(
        (a, b) =>
          new Date(b.concluido_em || 0).getTime() -
          new Date(a.concluido_em || 0).getTime()
      );
  }, [busca, chamados, filtroTipo]);

  const abrirNovo = () => {
    setChamadoSelecionado(null);
    setFormulario(formularioVazio);
    setBuscaClienteNome('');
    setBuscaClienteCodigo('');
    setCriandoNovaAcao(false);
    setMensagem(null);
    setModalAberto(true);
  };

  const abrirExistente = (chamado: ChamadoAssistenciaTecnica) => {
    setChamadoSelecionado(chamado);
    setFormulario(montarFormulario(chamado));
    setBuscaClienteNome('');
    setBuscaClienteCodigo('');
    setCriandoNovaAcao(false);
    setMensagem(null);
    setModalAberto(true);
  };

  const selecionarCliente = (cliente: Cliente) => {
    setFormulario((atual) => ({ ...atual, cliente_id: cliente.id }));
    setBuscaClienteNome('');
    setBuscaClienteCodigo('');
    setMensagem(null);
  };

  const alterarClienteSelecionado = () => {
    setFormulario((atual) => ({ ...atual, cliente_id: '' }));
    setBuscaClienteNome('');
    setBuscaClienteCodigo('');
  };

  const alterarDados = (chave: string, valor: string) => {
    setFormulario((atual) => ({
      ...atual,
      dados: { ...atual.dados, [chave]: valor }
    }));
  };

  const alterarConclusao = (chave: string, valor: string) => {
    setFormulario((atual) => ({
      ...atual,
      conclusao: { ...atual.conclusao, [chave]: valor }
    }));
  };

  const validar = (conclusao = false) => {
    if (!formulario.cliente_id) return 'Selecione o cliente.';
    if (formulario.titulo.trim().length < 3) return 'Informe uma descrição para o chamado.';
    if (!formulario.responsavel_email.trim()) {
      return 'Selecione o responsável pela ação.';
    }
    if (String(formulario.dados.acao || '').trim().length < 3) {
      return 'Descreva a ação necessária.';
    }

    if (!conclusao && !formulario.data_prevista) {
      return 'Informe a data prevista para a ação.';
    }

    if (conclusao) {
      const ausente = tipoAtual.camposConclusao.find(
        (campo) =>
          campo.obrigatorio &&
          !String(formulario.conclusao[campo.chave] || '').trim()
      );

      if (ausente) return `Preencha o campo ${ausente.rotulo}.`;
    }
    if (
      conclusao &&
      formulario.tipo === 'problema_peca_friese' &&
      formulario.conclusao.reposicao_garantia === 'sim' &&
      (!String(formulario.conclusao.responsavel_pendencia || '').trim() ||
        !String(formulario.conclusao.prazo_pendencia || '').trim())
    ) {
      return 'Informe o responsável e o prazo da reposição ou garantia.';
    }
    if (formulario.responsavel_email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formulario.responsavel_email)) {
      return 'Informe um e-mail válido para o responsável.';
    }
    return null;
  };

  const montarDados = () => ({
    cliente_id: formulario.cliente_id,
    tipo: formulario.tipo,
    status: formulario.status,
    titulo: formulario.titulo.trim(),
    responsavel_email: formulario.responsavel_email.trim().toLowerCase() || null,
    data_prevista: formulario.data_prevista
      ? new Date(formulario.data_prevista).toISOString()
      : null,
    orcamento_numero: formulario.orcamento_numero.trim() || null,
    item_numero: formulario.item_numero.trim() || null,
    dados: formulario.dados,
    conclusao: formulario.conclusao,
    observacoes: formulario.observacoes.trim() || null
  });

  const salvar = async () => {
    const erroValidacao = validar();
    if (erroValidacao) {
      setMensagem(erroValidacao);
      return;
    }

    const resultado = chamadoSelecionado
      ? await atualizar(chamadoSelecionado.id, montarDados())
      : await criar(montarDados());

    if (resultado) {
      setModalAberto(false);
      setMensagem(null);
    }
  };

  const iniciarNovaAcao = () => {
    setFormulario((atual) => ({
      ...atual,
      responsavel_email: '',
      data_prevista: '',
      dados: { ...atual.dados, acao: '' }
    }));
    setCriandoNovaAcao(true);
    setMensagem(null);
  };

  const cancelarNovaAcao = () => {
    if (chamadoSelecionado) {
      setFormulario(montarFormulario(chamadoSelecionado));
    }
    setCriandoNovaAcao(false);
    setMensagem(null);
  };

  const salvarNovaAcao = async () => {
    if (!chamadoSelecionado) return;

    const responsavel = formulario.responsavel_email.trim().toLowerCase();
    const descricao = String(formulario.dados.acao || '').trim();

    if (!responsavel) {
      setMensagem('Selecione o responsável pela ação.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(responsavel)) {
      setMensagem('Informe um e-mail válido para o responsável.');
      return;
    }
    if (descricao.length < 3) {
      setMensagem('Descreva a nova ação.');
      return;
    }
    if (!formulario.data_prevista) {
      setMensagem('Informe a data prevista para a ação.');
      return;
    }

    const resultado = await adicionarAcao(chamadoSelecionado, {
      descricao,
      responsavel_email: responsavel,
      data_prevista: formulario.data_prevista
        ? new Date(formulario.data_prevista).toISOString()
        : null
    });

    if (resultado) {
      setChamadoSelecionado(resultado);
      setFormulario(montarFormulario(resultado));
      setCriandoNovaAcao(false);
      setMensagem(null);
    }
  };

  const concluirChamado = async () => {
    if (!chamadoSelecionado) return;
    const erroValidacao = validar(true);
    if (erroValidacao) {
      setMensagem(erroValidacao);
      return;
    }

    const resultado = await concluir(chamadoSelecionado, montarDados());
    if (resultado.chamado) {
      setMensagem(resultado.aviso || 'Chamado concluído e Vendas foi notificada.');
      setChamadoSelecionado(resultado.chamado);
      setFormulario(montarFormulario(resultado.chamado));
      if (!resultado.aviso) setModalAberto(false);
    }
  };

  return (
    <section className="crm-card rounded-3xl p-5 sm:p-6">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h2 className="text-xl font-extrabold text-slate-950">Assistência técnica</h2>
          <p className="mt-1 text-sm text-slate-500">
            Ocorrências técnicas e de Engenharia vinculadas aos clientes.
          </p>
        </div>
        <Button onClick={abrirNovo} disabled={!clientes.length || !usuarioId}>
          Abrir chamado
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-3 py-4 md:grid-cols-[minmax(220px,1fr)_240px_220px]">
        <label>
          <span className="mb-1 block text-[11px] font-bold uppercase text-slate-500">Buscar</span>
          <input
            value={busca}
            onChange={(event) => setBusca(event.target.value)}
            placeholder="Cliente, chamado ou orçamento"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </label>
        <label>
          <span className="mb-1 block text-[11px] font-bold uppercase text-slate-500">Tipo</span>
          <select value={filtroTipo} onChange={(event) => setFiltroTipo(event.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
            <option value="todos">Todos os tipos</option>
            {TIPOS_CHAMADO.map((tipo) => <option key={tipo.valor} value={tipo.valor}>{tipo.rotulo}</option>)}
          </select>
        </label>
        <label>
          <span className="mb-1 block text-[11px] font-bold uppercase text-slate-500">Status</span>
          <select value={filtroStatus} onChange={(event) => setFiltroStatus(event.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
            <option value="ativos">Em aberto</option>
            <option value="todos">Todos</option>
            {STATUS_CHAMADO.map((status) => <option key={status.valor} value={status.valor}>{status.rotulo}</option>)}
          </select>
        </label>
      </div>

      {erro ? <p role="alert" className="mb-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{erro}</p> : null}

      {carregando ? (
        <div className="flex min-h-52 items-center justify-center"><LoadingSpinner /></div>
      ) : chamadosFiltrados.length === 0 ? (
        <EmptyState title="Nenhum chamado encontrado" description="Abra uma ocorrência técnica ou ajuste os filtros." icon={null} action={<Button onClick={abrirNovo}>Abrir chamado</Button>} />
      ) : (
        <TabelaChamados chamados={chamadosFiltrados} onAbrir={abrirExistente} />
      )}

      {filtroStatus === 'ativos' ? (
        <section className="mt-6 border-t border-slate-200 pt-5">
          <div className="mb-3">
            <h3 className="text-base font-extrabold text-slate-950">
              Histórico de concluídos
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              Chamados encerrados, do mais recente para o mais antigo.
            </p>
          </div>
          {chamadosConcluidos.length ? (
            <TabelaChamados
              chamados={chamadosConcluidos}
              historico
              onAbrir={abrirExistente}
            />
          ) : (
            <p className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-5 text-sm text-slate-500">
              Nenhum chamado concluído encontrado.
            </p>
          )}
        </section>
      ) : null}

      {modalAberto ? (
        <Modal
          title={chamadoSelecionado ? `Chamado ${chamadoSelecionado.numero_chamado}` : 'Abrir chamado técnico'}
          subtitle={tipoAtual.resumo}
          onClose={() => setModalAberto(false)}
          bloquearFechamento={salvando}
          footer={
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secondary" onClick={() => setModalAberto(false)} disabled={salvando}>Fechar</Button>
              {criandoNovaAcao ? (
                <>
                  <Button
                    variant="secondary"
                    onClick={cancelarNovaAcao}
                    disabled={salvando}
                  >
                    Cancelar ação
                  </Button>
                  <Button
                    onClick={salvarNovaAcao}
                    loading={salvando}
                    loadingText="Salvando..."
                  >
                    Salvar ação
                  </Button>
                </>
              ) : !somenteLeitura ? (
                <Button onClick={salvar} loading={salvando} loadingText="Salvando...">
                  {chamadoSelecionado ? 'Salvar alterações' : 'Salvar chamado'}
                </Button>
              ) : null}
              {chamadoSelecionado && !somenteLeitura && !criandoNovaAcao ? (
                <Button variant="success" onClick={concluirChamado} loading={salvando} loadingText="Concluindo...">
                  Concluir chamado
                </Button>
              ) : null}
            </div>
          }
        >
          <div className="space-y-6">
            {mensagem ? <p role="alert" className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">{mensagem}</p> : null}

            <section>
              <h3 className="mb-3 text-sm font-extrabold uppercase text-slate-700">Identificação</h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <span className="mb-1 block text-[11px] font-bold uppercase text-slate-500">Cliente *</span>
                  {clienteSelecionadoFormulario ? (
                    <div className="flex flex-col gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <strong className="block truncate text-sm text-slate-950">
                          {clienteSelecionadoFormulario.nome_fantasia || clienteSelecionadoFormulario.empresa}
                        </strong>
                        <span className="text-xs text-slate-600">
                          Cód. ERP: {clienteSelecionadoFormulario.codigo_cliente || 'Não informado'}
                          {clienteSelecionadoFormulario.cidade ? ` · ${clienteSelecionadoFormulario.cidade}` : ''}
                          {clienteSelecionadoFormulario.estado ? ` - ${clienteSelecionadoFormulario.estado}` : ''}
                        </span>
                      </div>
                      {!chamadoSelecionado ? (
                        <Button variant="secondary" onClick={alterarClienteSelecionado}>
                          Alterar cliente
                        </Button>
                      ) : null}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <label className="flex flex-col gap-1">
                          <span className="crm-label">Buscar cliente</span>
                          <input
                            type="text"
                            value={buscaClienteNome}
                            onChange={(event) => setBuscaClienteNome(event.target.value)}
                            className="crm-field rounded-xl px-3 py-2 text-sm"
                            placeholder="Nome, fantasia, CNPJ, cidade..."
                            autoComplete="off"
                          />
                        </label>
                        <label className="flex flex-col gap-1">
                          <span className="crm-label">Cód. ERP</span>
                          <input
                            type="text"
                            value={buscaClienteCodigo}
                            onChange={(event) => setBuscaClienteCodigo(event.target.value)}
                            className="crm-field rounded-xl px-3 py-2 text-sm"
                            placeholder="Ex.: 000123-01"
                            autoComplete="off"
                          />
                        </label>
                      </div>

                      {buscaClienteNome.trim() || buscaClienteCodigo.trim() ? (
                        clientesEncontrados.length ? (
                          <div className="overflow-hidden rounded-xl border border-slate-200" role="listbox" aria-label="Clientes encontrados">
                            <div className="border-b border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-500">
                              {clientesEncontrados.length.toLocaleString('pt-BR')} cliente(s) encontrado(s)
                              {clientesEncontrados.length > 12 ? ' · refine a busca para ver menos resultados' : ''}
                            </div>
                            {clientesEncontrados.slice(0, 12).map((cliente) => (
                              <button
                                key={cliente.id}
                                type="button"
                                role="option"
                                aria-selected="false"
                                onClick={() => selecionarCliente(cliente)}
                                className="flex w-full flex-col gap-1 border-t border-slate-100 px-3 py-3 text-left first:border-t-0 hover:bg-amber-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-amber-500 sm:flex-row sm:items-center sm:justify-between"
                              >
                                <span className="font-semibold text-slate-900">
                                  {cliente.nome_fantasia || cliente.empresa}
                                </span>
                                <span className="text-xs text-slate-500">
                                  {cliente.codigo_cliente || 'Sem cód. ERP'}
                                  {cliente.cidade ? ` · ${cliente.cidade}` : ''}
                                  {cliente.estado ? ` - ${cliente.estado}` : ''}
                                </span>
                              </button>
                            ))}
                          </div>
                        ) : (
                          <p className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-sm text-slate-600">
                            Nenhum cliente encontrado com esses critérios.
                          </p>
                        )
                      ) : (
                        <p className="text-xs text-slate-500">
                          Digite o nome ou o código ERP para localizar o cliente.
                        </p>
                      )}
                    </div>
                  )}
                </div>
                <label className="block">
                  <span className="mb-1 block text-[11px] font-bold uppercase text-slate-500">Tipo de ocorrência *</span>
                  <select value={formulario.tipo} onChange={(event) => setFormulario((atual) => ({ ...atual, tipo: event.target.value as TipoChamadoAssistencia, dados: {}, conclusao: {} }))} disabled={somenteLeitura} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100">
                    {TIPOS_CHAMADO.map((tipo) => <option key={tipo.valor} value={tipo.valor}>{tipo.rotulo}</option>)}
                  </select>
                </label>
                <label className="block sm:col-span-2">
                  <span className="mb-1 block text-[11px] font-bold uppercase text-slate-500">Descrição *</span>
                  <input value={formulario.titulo} onChange={(event) => setFormulario((atual) => ({ ...atual, titulo: event.target.value }))} disabled={somenteLeitura} maxLength={180} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100" placeholder="Descreva a ocorrência" />
                </label>
                {chamadoSelecionado ? (
                  <label className="block">
                    <span className="mb-1 block text-[11px] font-bold uppercase text-slate-500">Status</span>
                    <select value={formulario.status} onChange={(event) => setFormulario((atual) => ({ ...atual, status: event.target.value as StatusChamadoAssistencia }))} disabled={somenteLeitura} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100">
                      {STATUS_CHAMADO.filter((status) => status.valor !== 'concluido').map((status) => <option key={status.valor} value={status.valor}>{status.rotulo}</option>)}
                      {somenteLeitura ? <option value="concluido">Concluído</option> : null}
                    </select>
                  </label>
                ) : null}
              </div>
            </section>

            {!chamadoSelecionado || criandoNovaAcao ? (
              <section className="border-t border-slate-200 pt-5">
                <div className="mb-3">
                  <h3 className="text-sm font-extrabold uppercase text-slate-700">
                    {chamadoSelecionado ? 'Nova ação' : 'Primeira ação'}
                  </h3>
                  <p className="mt-1 text-sm text-slate-500">
                    O responsável receberá um alerta por e-mail ao salvar.
                  </p>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="block">
                    <span className="mb-1 block text-[11px] font-bold uppercase text-slate-500">
                      Responsável *
                    </span>
                    <input
                      type="email"
                      list="emails-responsaveis-crm"
                      value={formulario.responsavel_email}
                      onChange={(event) =>
                        setFormulario((atual) => ({
                          ...atual,
                          responsavel_email: event.target.value
                        }))
                      }
                      autoComplete="off"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      placeholder="Digite o e-mail"
                    />
                    <datalist id="emails-responsaveis-crm">
                      {emailsResponsaveis.map((email) => (
                        <option key={email} value={email} />
                      ))}
                    </datalist>
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-[11px] font-bold uppercase text-slate-500">
                      Data prevista
                    </span>
                    <input
                      type="datetime-local"
                      value={formulario.data_prevista}
                      onChange={(event) =>
                        setFormulario((atual) => ({
                          ...atual,
                          data_prevista: event.target.value
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </label>
                  <label className="block sm:col-span-2">
                    <span className="mb-1 block text-[11px] font-bold uppercase text-slate-500">
                      Ação *
                    </span>
                    <textarea
                      rows={3}
                      value={String(formulario.dados.acao || '')}
                      onChange={(event) => alterarDados('acao', event.target.value)}
                      maxLength={1000}
                      className="w-full resize-y rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      placeholder="Descreva a ação necessária"
                    />
                  </label>
                </div>
              </section>
            ) : null}

            {chamadoSelecionado ? (
              <section className="border-t border-slate-200 pt-5">
                <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h3 className="text-sm font-extrabold uppercase text-slate-700">
                      Ações
                    </h3>
                    <p className="mt-1 text-sm text-slate-500">
                      Histórico da mais recente para a mais antiga.
                    </p>
                  </div>
                  {!somenteLeitura && !criandoNovaAcao ? (
                    <Button onClick={iniciarNovaAcao}>Nova ação</Button>
                  ) : null}
                </div>

                {acoesOrdenadas.length ? (
                  <div className="overflow-hidden rounded-xl border border-slate-200">
                    {acoesOrdenadas.map((acao, indice) => (
                      <div
                        key={acao.id}
                        className="grid gap-3 border-t border-slate-200 px-4 py-4 first:border-t-0 lg:grid-cols-[minmax(260px,1fr)_minmax(180px,0.7fr)_160px]"
                      >
                        <div className="min-w-0">
                          <div className="mb-1 flex flex-wrap items-center gap-2">
                            <strong className="text-sm text-slate-950">
                              {indice === 0 ? 'Ação atual' : 'Ação anterior'}
                            </strong>
                            {acao.alerta_enviado_em ? (
                              <span className="rounded-full border border-green-200 bg-green-50 px-2 py-0.5 text-[11px] font-bold text-green-700">
                                Alerta enviado
                              </span>
                            ) : null}
                          </div>
                          <p className="whitespace-pre-wrap text-sm text-slate-700">
                            {acao.descricao}
                          </p>
                        </div>
                        <div className="min-w-0 text-sm text-slate-600">
                          <span className="block text-[11px] font-bold uppercase text-slate-500">
                            Responsável
                          </span>
                          <span className="block truncate">
                            {acao.responsavel_email}
                          </span>
                          <span className="mt-2 block text-xs text-slate-500">
                            Criada por {acao.criado_por_email}
                          </span>
                        </div>
                        <div className="text-sm text-slate-600">
                          <span className="block text-[11px] font-bold uppercase text-slate-500">
                            Prazo
                          </span>
                          <span className="block">
                            {formatarDataHora(acao.data_prevista)}
                          </span>
                          <span className="mt-2 block text-xs text-slate-500">
                            {formatarDataHora(acao.created_at)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-5 text-sm text-slate-500">
                    Nenhuma ação registrada neste chamado.
                  </p>
                )}
              </section>
            ) : null}

            {chamadoSelecionado ? (
              <section className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <h3 className="mb-1 text-sm font-extrabold uppercase text-slate-700">Conclusão da ocorrência</h3>
                <p className="mb-3 text-sm text-slate-500">Preencha os resultados antes de concluir. Vendas receberá a confirmação por e-mail.</p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {tipoAtual.camposConclusao.map((campo) => <CampoFormulario key={campo.chave} campo={campo} valor={formulario.conclusao[campo.chave]} desabilitado={somenteLeitura} onChange={(valor) => alterarConclusao(campo.chave, valor)} />)}
                </div>
                {somenteLeitura ? <p className="mt-4 text-sm font-semibold text-green-700">Concluído em {formatarDataHora(chamadoSelecionado.concluido_em)} por {chamadoSelecionado.concluido_por_email || 'usuário do CRM'}.</p> : null}
              </section>
            ) : null}
          </div>
        </Modal>
      ) : null}
    </section>
  );
}
