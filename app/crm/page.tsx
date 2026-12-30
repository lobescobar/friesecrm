'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import { supabase } from '../../lib/supabase';
import ErrorBoundary from '../components/ErrorBoundary';
import { useAuth } from '../../hooks/useAuth';
import { useClientes, useFiltragemClientes } from '../../hooks/useClientes';
import { useContatos } from '../../hooks/useContatos';
import { useClienteMontado } from '../../hooks/useClienteMontado';
import { useNavegacaoCRM } from '../../hooks/useNavegacaoCRM';
import { Cliente } from '../../types';
import type { AreaCRM } from '../../types/crmNavegacao';
import Button from '../../components/ui/Button';
import EmptyState from '../../components/ui/EmptyState';
import LoadingSpinner from '../../components/ui/LoadingSpinner';
import CrmHeader from '../../components/crm/layout/CrmHeader';
import ResumoIndicadores from '../../components/crm/dashboard/ResumoIndicadores';
import FiltrosClientes from '../../components/crm/clientes/FiltrosClientes';
import TabelaClientes from '../../components/crm/clientes/TabelaClientes';
import ClienteModal from '../../components/crm/cliente-modal/ClienteModal';
import GestaoUsuarios from '../../components/crm/admin/GestaoUsuarios';
import AuditoriaAdmin from '../../components/crm/admin/AuditoriaAdmin';
import AlertaOrcamentosAbertos from '../../components/crm/orcamentos/AlertaOrcamentosAbertos';
import FunilOrcamentos from '../../components/crm/orcamentos/FunilOrcamentos';
import NavegacaoAreasCRM from '../../components/crm/pagina/NavegacaoAreasCRM';
import AssistenciaTecnica from '../../components/crm/assistencia/AssistenciaTecnica';
import Programacao from '../../components/crm/pcp/Programacao';
import { OrcamentoAbertoResumo } from '../../hooks/useOrcamentosAbertos';
import type { ClienteModalSecao } from '../../components/crm/cliente-modal/ClienteModalNav';
import { limparCachesCRM } from '../../utils/sessionCache';

const MapaClientes = dynamic(() => import('../../components/crm/mapa/MapaClientes'), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center bg-slate-100 text-slate-400">
      Carregando mapa...
    </div>
  )
});

function CRMContent() {
  const router = useRouter();
  const clienteMontado = useClienteMontado();

  const {
    navegacaoCRM,
    navegacaoInicialCarregada,
    atualizarParametrosNavegacao,
    resetarNavegacao
  } = useNavegacaoCRM();

  const [opInicial, setOpInicial] = useState('');
  const [areaAtiva, setAreaAtiva] = useState<AreaCRM>('funil');

  const clienteParametro = navegacaoCRM.cliente;
  const secaoParametro = navegacaoCRM.aba;
  const orcamentoParametro = navegacaoCRM.orcamento;

  const {
    user,
    profile,
    loading: verificandoLogin,
    error: erroAuth,
    isAdmin
  } = useAuth();

  const areaAtivaPermitida: AreaCRM =
    profile?.role === 'tecnica' && areaAtiva === 'funil'
      ? 'assistencia'
      : !isAdmin &&
          (areaAtiva === 'administracao' || areaAtiva === 'auditoria')
        ? 'funil'
        : areaAtiva;

  const areaDependeDaListaDeClientes =
    areaAtivaPermitida === 'clientes' ||
    areaAtivaPermitida === 'mapa' ||
    areaAtivaPermitida === 'assistencia' ||
    (isAdmin && areaAtivaPermitida === 'administracao');

  const {
    clientes,
    loading: carregandoClientes,
    loaded: clientesCarregados,
    error: erroClientes,
    carregarClientes,
    atualizarCliente
  } = useClientes(profile, areaDependeDaListaDeClientes);

  const {
    buscaEmpresa,
    setBuscaEmpresa,
    buscaCodigo,
    setBuscaCodigo,
    filtroStatus,
    setFiltroStatus,
    filtroEstado,
    setFiltroEstado,
    filtroSegmento,
    setFiltroSegmento,
    ordenacao,
    alternarOrdenacao,
    clientesFiltrados,
    estadosUnicos,
    segmentosUnicos,
    filtrosAtivos,
    limparFiltros
  } = useFiltragemClientes(clientes);

  const [clienteSelecionado, setClienteSelecionado] = useState<Cliente | null>(null);
  const [historicoInicialAberto, setHistoricoInicialAberto] = useState(false);
  const [orcamentoHistoricoFoco, setOrcamentoHistoricoFoco] = useState<string | null>(null);
  const [versaoOrcamentosAbertos, setVersaoOrcamentosAbertos] = useState(0);
  const [erroAberturaCliente, setErroAberturaCliente] = useState<string | null>(null);
  const [chamadoAssistenciaFoco, setChamadoAssistenciaFoco] = useState<string | null>(null);
  const clientesIndividuaisRef = useRef(new Map<string, Cliente>());

  const {
    contatos,
    carregarContatos,
    adicionarContato,
    atualizarContato,
    excluirContato,
    loading: carregandoContatos,
    error: erroContatos
  } = useContatos();

  const possuiClientesEmTela = clientes.length > 0;
  const carregamentoInicialClientes =
    areaDependeDaListaDeClientes &&
    !clientesCarregados &&
    !possuiClientesEmTela;
  const atualizandoClientesEmSegundoPlano =
    areaDependeDaListaDeClientes &&
    carregandoClientes &&
    possuiClientesEmTela;
  const erroBloqueanteClientes =
    areaDependeDaListaDeClientes &&
    Boolean(erroClientes) &&
    !possuiClientesEmTela;

  const buscarClientePorId = useCallback(
    async (clienteId: string) => {
      const clienteIndividual = clientesIndividuaisRef.current.get(clienteId);

      if (clienteIndividual) {
        return clienteIndividual;
      }

      const { data, error } = await supabase
        .from('clientes')
        .select('*')
        .eq('id', clienteId)
        .maybeSingle();

      if (error) {
        throw error;
      }

      const clienteEncontrado = (data as Cliente | null) || null;

      if (clienteEncontrado) {
        clientesIndividuaisRef.current.set(clienteId, clienteEncontrado);
      }

      return clienteEncontrado;
    },
    []
  );

  useEffect(() => {
    if (!verificandoLogin && !profile) {
      router.push('/login');
    }
  }, [verificandoLogin, profile, router]);

  useEffect(() => {
    if (clienteSelecionado?.id) {
      carregarContatos(clienteSelecionado.id);
    }
  }, [clienteSelecionado?.id, carregarContatos]);

  useEffect(() => {
    let efeitoAtivo = true;

    if (!clienteParametro) {
      const timeoutId = window.setTimeout(() => {
        if (!efeitoAtivo) {
          return;
        }

        setClienteSelecionado(null);
        setHistoricoInicialAberto(false);
        setOrcamentoHistoricoFoco(null);
        setErroAberturaCliente(null);
      }, 0);

      return () => {
        efeitoAtivo = false;
        window.clearTimeout(timeoutId);
      };
    }

    const carregarClienteDaNavegacao = async () => {
      try {
        const clienteEncontrado = await buscarClientePorId(clienteParametro);

        if (!efeitoAtivo) {
          return;
        }

        if (!clienteEncontrado) {
          resetarNavegacao();
          setClienteSelecionado(null);
          setHistoricoInicialAberto(false);
          setOrcamentoHistoricoFoco(null);
          return;
        }

        setErroAberturaCliente(null);
        setClienteSelecionado(clienteEncontrado);
        setHistoricoInicialAberto(
          secaoParametro === 'historico' || Boolean(orcamentoParametro)
        );
        setOrcamentoHistoricoFoco(orcamentoParametro);
      } catch (error) {
        if (!efeitoAtivo) {
          return;
        }

        console.error('Erro ao abrir cliente pela navegação:', error);
        setErroAberturaCliente('Não foi possível abrir os dados do cliente.');
      }
    };

    void carregarClienteDaNavegacao();

    return () => {
      efeitoAtivo = false;
    };
  }, [
    buscarClientePorId,
    clienteParametro,
    secaoParametro,
    orcamentoParametro,
    resetarNavegacao
  ]);

  const sair = async () => {
    resetarNavegacao();
    limparCachesCRM();
    await supabase.auth.signOut();
    router.push('/login');
  };

  const atualizarClienteSelecionado = async (
    id: string,
    dados: Partial<Cliente>
  ) => {
    const atualizado = await atualizarCliente(id, dados);
    clientesIndividuaisRef.current.set(id, atualizado);
    setClienteSelecionado((atual) =>
      atual?.id === id ? { ...atual, ...atualizado } : atual
    );
    return atualizado;
  };

  const atualizarAlertaOrcamentosAbertos = () => {
    setVersaoOrcamentosAbertos((versaoAtual) => versaoAtual + 1);
  };

  const selecionarCliente = async (cliente: Cliente) => {
    try {
      const clienteCompleto = await buscarClientePorId(cliente.id);

      if (!clienteCompleto) {
        setErroAberturaCliente('Cliente não encontrado.');
        return;
      }

      setErroAberturaCliente(null);
      setHistoricoInicialAberto(false);
      setOrcamentoHistoricoFoco(null);
      setClienteSelecionado(clienteCompleto);
      atualizarParametrosNavegacao({
        cliente: clienteCompleto.id,
        aba: 'dados',
        orcamento: null
      });
    } catch (error) {
      console.error('Erro ao abrir cliente:', error);
      setErroAberturaCliente('Não foi possível abrir os dados do cliente.');
    }
  };

  const abrirClienteDoFunil = async (clienteId: string) => {
    try {
      const cliente = await buscarClientePorId(clienteId);

      if (!cliente) {
        setErroAberturaCliente('Cliente não encontrado.');
        return;
      }

      setErroAberturaCliente(null);
      await selecionarCliente(cliente);
    } catch (error) {
      console.error('Erro ao abrir cliente pelo funil:', error);
      setErroAberturaCliente('Não foi possível abrir os dados do cliente.');
    }
  };

  const abrirHistoricoPorCliente = async (
    clienteId: string,
    numeroOrcamento: string
  ) => {
    try {
      const cliente = await buscarClientePorId(clienteId);

      if (!cliente) {
        setErroAberturaCliente('Cliente não encontrado.');
        return;
      }

      setErroAberturaCliente(null);
      setHistoricoInicialAberto(true);
      setOrcamentoHistoricoFoco(numeroOrcamento);
      setClienteSelecionado(cliente);
      atualizarParametrosNavegacao({
        cliente: cliente.id,
        aba: 'historico',
        orcamento: numeroOrcamento
      });
    } catch (error) {
      console.error('Erro ao abrir histórico do cliente:', error);
      setErroAberturaCliente('Não foi possível abrir o histórico do cliente.');
    }
  };

  const abrirHistoricoPorOrcamentoAberto = (orcamento: OrcamentoAbertoResumo) => {
    if (!orcamento.cliente_id) {
      return;
    }

    void abrirHistoricoPorCliente(
      orcamento.cliente_id,
      orcamento.numero_orcamento
    );
  };

  const alterarSecaoCliente = (secao: ClienteModalSecao) => {
    setHistoricoInicialAberto(secao === 'historico');

    if (secao !== 'historico') {
      setOrcamentoHistoricoFoco(null);
    }

    atualizarParametrosNavegacao({
      aba: secao,
      orcamento: secao === 'historico' ? orcamentoHistoricoFoco : null
    });
  };

  const alterarOrcamentoHistorico = (numeroOrcamento: string | null) => {
    setHistoricoInicialAberto(true);
    setOrcamentoHistoricoFoco(numeroOrcamento);

    atualizarParametrosNavegacao({
      aba: 'historico',
      orcamento: numeroOrcamento
    });
  };

  const fecharClienteSelecionado = () => {
    setClienteSelecionado(null);
    setHistoricoInicialAberto(false);
    setOrcamentoHistoricoFoco(null);
    resetarNavegacao();
  };

  const abrirChamadoAssistencia = (chamadoId: string) => {
    setChamadoAssistenciaFoco(chamadoId);
    setClienteSelecionado(null);
    setHistoricoInicialAberto(false);
    setOrcamentoHistoricoFoco(null);
    resetarNavegacao();
    setAreaAtiva('assistencia');
  };

  const consumirChamadoAssistenciaFoco = useCallback(() => {
    setChamadoAssistenciaFoco(null);
  }, []);

  if (!clienteMontado || !navegacaoInicialCarregada || verificandoLogin) {
    return (
      <main className="min-h-screen bg-slate-100 px-4 py-8">
        <div className="mx-auto max-w-xl">
          <LoadingSpinner label="Iniciando sistema..." />
        </div>
      </main>
    );
  }

  if (!profile) {
    return null;
  }

  return (
    <main className="min-h-screen bg-slate-100 text-slate-900">
      <div className="mx-auto max-w-7xl px-4 py-4">
        <CrmHeader
          isAdmin={isAdmin}
          usuarioEmail={user?.email}
          onImportacaoSucesso={carregarClientes}
          onImportacaoOrcamentosSucesso={atualizarAlertaOrcamentosAbertos}
          onSair={sair}
        />

        {erroAuth ? (
          <div
            className="mb-4 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
            role="alert"
          >
            {erroAuth}
          </div>
        ) : null}

        {erroAberturaCliente ? (
          <div
            className="mb-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
            role="alert"
          >
            {erroAberturaCliente}
          </div>
        ) : null}

        <NavegacaoAreasCRM
          areaAtiva={areaAtivaPermitida}
          isAdmin={isAdmin}
          perfil={profile.role}
          onChange={area => { setOpInicial(''); setAreaAtiva(area); }}
        />

        {carregamentoInicialClientes ? (
          <div className="space-y-4">
            <LoadingSpinner label="Carregando clientes..." />
            <div className="grid gap-3 lg:grid-cols-4">
              {[1, 2, 3, 4].map((item) => (
                <div
                  key={item}
                  className="h-24 animate-pulse rounded-2xl border border-slate-200 bg-white"
                />
              ))}
            </div>
          </div>
        ) : erroBloqueanteClientes ? (
          <EmptyState
            title="Não foi possível carregar os clientes"
            description={erroClientes || 'Erro ao carregar clientes.'}
            action={
              <Button type="button" onClick={carregarClientes}>
                Tentar novamente
              </Button>
            }
          />
        ) : (
          <>
            {atualizandoClientesEmSegundoPlano ? (
              <div
                className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800"
                role="status"
              >
                Sincronizando dados em segundo plano...
              </div>
            ) : null}

            {erroClientes ? (
              <div
                className="mb-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
                role="alert"
              >
                Não foi possível atualizar os clientes agora. Os dados em tela foram mantidos.
              </div>
            ) : null}

            {areaAtivaPermitida === 'clientes' ? (
              <div className="space-y-4">
                <ResumoIndicadores
                  clientes={clientes}
                  clientesFiltrados={clientesFiltrados}
                />

                <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                  <FiltrosClientes
                    buscaEmpresa={buscaEmpresa}
                    setBuscaEmpresa={setBuscaEmpresa}
                    buscaCodigo={buscaCodigo}
                    setBuscaCodigo={setBuscaCodigo}
                    filtroStatus={filtroStatus}
                    setFiltroStatus={setFiltroStatus}
                    filtroEstado={filtroEstado}
                    setFiltroEstado={setFiltroEstado}
                    filtroSegmento={filtroSegmento}
                    setFiltroSegmento={setFiltroSegmento}
                    estadosUnicos={estadosUnicos}
                    segmentosUnicos={segmentosUnicos}
                    filtrosAtivos={filtrosAtivos}
                    totalClientes={clientes.length}
                    totalFiltrado={clientesFiltrados.length}
                    onLimparFiltros={limparFiltros}
                  />

                  <TabelaClientes
                    clientes={clientesFiltrados}
                    totalClientes={clientes.length}
                    ordenacao={ordenacao}
                    onOrdenar={alternarOrdenacao}
                    onSelecionarCliente={selecionarCliente}
                    onLimparFiltros={limparFiltros}
                  />
                </section>
              </div>
            ) : null}

            {areaAtivaPermitida === 'mapa' ? (
              <section className="crm-card overflow-hidden rounded-3xl p-3 sm:p-4">
                <div className="h-[420px] overflow-hidden rounded-2xl border border-slate-200 bg-white sm:h-[520px]">
                  <MapaClientes
                    clientes={clientesFiltrados}
                    clienteSelecionadoId={clienteSelecionado?.id}
                    onSelecionarCliente={selecionarCliente}
                  />
                </div>
              </section>
            ) : null}

            {(areaAtivaPermitida === 'funil' ||
              (!isAdmin &&
                (areaAtivaPermitida === 'administracao' ||
                  areaAtivaPermitida === 'auditoria'))) ? (
              <section className="crm-card overflow-hidden rounded-3xl p-2">
                <FunilOrcamentos
                  isAdmin={isAdmin}
                  refreshKey={versaoOrcamentosAbertos}
                  onSelecionarCliente={abrirClienteDoFunil}
                  onSelecionarOrcamento={abrirHistoricoPorCliente}
                />
              </section>
            ) : null}

            {areaAtivaPermitida === 'orcamentos' ? (
              <section className="crm-card overflow-hidden rounded-3xl p-2">
                <AlertaOrcamentosAbertos
                  refreshKey={versaoOrcamentosAbertos}
                  mostrarVazio
                  onSelecionarOrcamento={abrirHistoricoPorOrcamentoAberto}
                />
              </section>
            ) : null}

            {areaAtivaPermitida === 'assistencia' ? (
              <AssistenciaTecnica
                isAdmin={isAdmin}
                clientes={clientes}
                usuarioId={user?.id || ''}
                usuarioEmail={user?.email || profile?.email || ''}
                chamadoInicialId={chamadoAssistenciaFoco}
                onChamadoInicialConsumido={consumirChamadoAssistenciaFoco}
              />
            ) : null}

            {areaAtivaPermitida === 'pcp' ? (
              isAdmin || profile.role === 'pcp' ? <Programacao key={opInicial} opInicial={opInicial} /> : (
                <p className="crm-card rounded-3xl p-6">Programação disponível para PCP e Administração.</p>
              )
            ) : null}

            {isAdmin && areaAtivaPermitida === 'administracao' ? (
              <section className="space-y-4">
                <GestaoUsuarios
                  segmentosDisponiveis={segmentosUnicos}
                  estadosDisponiveis={estadosUnicos}
                />
              </section>
            ) : null}

            {isAdmin && areaAtivaPermitida === 'auditoria' ? (
              <section className="space-y-4">
                <AuditoriaAdmin />
              </section>
            ) : null}
          </>
        )}
      </div>

      {clienteSelecionado ? (
        <ClienteModal
          key={clienteSelecionado.id}
          cliente={clienteSelecionado}
          contatos={contatos}
          carregandoContatos={carregandoContatos}
          erroContatos={erroContatos}
          historicoInicialAberto={historicoInicialAberto}
          orcamentoHistoricoFoco={orcamentoHistoricoFoco}
          secaoInicial={secaoParametro}
          onSecaoChange={alterarSecaoCliente}
          onOrcamentoHistoricoChange={alterarOrcamentoHistorico}
          onAbrirPedido={isAdmin || profile?.role === 'pcp' ? pedido => {
            fecharClienteSelecionado();
            setOpInicial(pedido);
            setAreaAtiva('pcp');
          } : undefined}
          onAbrirChamado={abrirChamadoAssistencia}
          isAdmin={isAdmin}
          usuarioId={user?.id || ''}
          usuarioEmail={user?.email || profile?.email || ''}
          onClose={fecharClienteSelecionado}
          onAtualizarCliente={atualizarClienteSelecionado}
          onAdicionarContato={adicionarContato}
          onAtualizarContato={atualizarContato}
          onExcluirContato={excluirContato}
        />
      ) : null}
    </main>
  );
}

export default function MiniCRM() {
  return (
    <ErrorBoundary>
      <CRMContent />
    </ErrorBoundary>
  );
}














