'use client';

import { Fragment, useEffect, useRef, useState } from 'react';
import Button from '../../ui/Button';
import LoadingSpinner from '../../ui/LoadingSpinner';
import {
  FILTROS_FUNIL_ORCAMENTOS,
  FunilMetaVendedor,
  FunilOrcamentoResumoStatus,
  FunilMetasResumo,
  useFunilOrcamentos
} from '../../../hooks/useFunilOrcamentos';

type FunilOrcamentosProps = {
  isAdmin: boolean;
  refreshKey?: number;
  onSelecionarCliente: (clienteId: string) => void;
  onSelecionarOrcamento: (
    clienteId: string,
    numeroOrcamento: string
  ) => void;
};

type OpcaoFiltroMultiplo = {
  valor: string;
  rotulo: string;
};

const STATUS_VISUAL: Record<
  FunilOrcamentoResumoStatus['status'],
  {
    barra: string;
    texto: string;
    fundo: string;
    borda: string;
  }
> = {
  A: {
    barra: 'bg-blue-700',
    texto: 'text-blue-800',
    fundo: 'bg-blue-50',
    borda: 'border-blue-200'
  },
  B: {
    barra: 'bg-green-700',
    texto: 'text-green-800',
    fundo: 'bg-green-50',
    borda: 'border-green-200'
  },
  P: {
    barra: 'bg-amber-500',
    texto: 'text-amber-800',
    fundo: 'bg-amber-50',
    borda: 'border-amber-200'
  },
  C: {
    barra: 'bg-red-700',
    texto: 'text-red-800',
    fundo: 'bg-red-50',
    borda: 'border-red-200'
  }
};

function formatarNumero(valor: number) {
  return valor.toLocaleString('pt-BR');
}

function formatarMoeda(valor: number) {
  return valor.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0
  });
}

function formatarPercentual(valor: number) {
  return `${formatarNumero(valor)}%`;
}

function formatarData(valor: string) {
  if (!valor) {
    return '-';
  }

  const dataIso = valor.match(/^(\d{4})-(\d{2})-(\d{2})/);

  if (dataIso) {
    return `${dataIso[3]}/${dataIso[2]}/${dataIso[1]}`;
  }

  return valor;
}

function classeSaldo(valor: number) {
  if (valor >= 0) {
    return 'text-green-700';
  }

  return 'text-red-700';
}

function descreverFiltroMultiplo(
  valores: string[],
  opcoes: OpcaoFiltroMultiplo[],
  valorTodos: string,
  rotuloTodos: string
) {
  if (valores.includes(valorTodos) || valores.length === 0) {
    return rotuloTodos;
  }

  if (valores.length === 1) {
    return (
      opcoes.find((opcao) => opcao.valor === valores[0])?.rotulo || valores[0]
    );
  }

  return `${valores.length} selecionados`;
}

function ordenarSelecaoPorOpcoes(
  valores: string[],
  opcoes: OpcaoFiltroMultiplo[]
) {
  const ordem = new Map(opcoes.map((opcao, indice) => [opcao.valor, indice]));

  return [...valores].sort(
    (a, b) => (ordem.get(a) ?? 999) - (ordem.get(b) ?? 999)
  );
}

function FiltroMultiplo({
  label,
  ariaLabel,
  valores,
  opcoes,
  valorTodos,
  rotuloTodos,
  incluirTodos = true,
  onChange
}: {
  label: string;
  ariaLabel: string;
  valores: string[];
  opcoes: OpcaoFiltroMultiplo[];
  valorTodos: string;
  rotuloTodos: string;
  incluirTodos?: boolean;
  onChange: (valores: string[]) => void;
}) {
  const [aberto, setAberto] = useState(false);
  const [valoresPendentes, setValoresPendentes] = useState(valores);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const todosSelecionados =
    valoresPendentes.includes(valorTodos) || valoresPendentes.length === 0;
  const textoBotao = descreverFiltroMultiplo(
    valores,
    opcoes,
    valorTodos,
    rotuloTodos
  );

  useEffect(() => {
    if (!aberto) {
      return;
    }

    function fecharAoClicarFora(event: MouseEvent) {
      const alvo = event.target;

      if (
        alvo instanceof Node &&
        containerRef.current &&
        !containerRef.current.contains(alvo)
      ) {
        setAberto(false);
      }
    }

    document.addEventListener('mousedown', fecharAoClicarFora);

    return () => {
      document.removeEventListener('mousedown', fecharAoClicarFora);
    };
  }, [aberto]);

  function alternarMenu() {
    if (!aberto) {
      setValoresPendentes(valores);
    }

    setAberto((valorAtual) => !valorAtual);
  }

  function alternarTodos() {
    setValoresPendentes([valorTodos]);
  }

  function alternarValor(valor: string) {
    if (todosSelecionados) {
      setValoresPendentes([valor]);
      return;
    }

    if (valoresPendentes.includes(valor)) {
      const proximaSelecao = valoresPendentes.filter((item) => item !== valor);

      if (proximaSelecao.length === 0) {
        setValoresPendentes(incluirTodos ? [valorTodos] : [valor]);
        return;
      }

      setValoresPendentes(ordenarSelecaoPorOpcoes(proximaSelecao, opcoes));
      return;
    }

    setValoresPendentes(
      ordenarSelecaoPorOpcoes([...valoresPendentes, valor], opcoes)
    );
  }

  function aplicarSelecao() {
    onChange(valoresPendentes);
    setAberto(false);
  }

  return (
    <div className="relative" ref={containerRef}>
      <span className="mb-1 block text-[11px] font-bold uppercase tracking-widest text-slate-500">
        {label}
      </span>
      <button
        type="button"
        className="flex h-[30px] w-full items-center justify-between gap-2 rounded-lg border border-slate-300 bg-white px-[10px] py-0 text-left text-sm font-semibold text-slate-900 shadow-sm outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200"
        aria-label={ariaLabel}
        aria-expanded={aberto}
        aria-haspopup="dialog"
        onClick={alternarMenu}
      >
        <span className="min-w-0 truncate">{textoBotao}</span>
        <span className="text-xs text-slate-500" aria-hidden="true">
          v
        </span>
      </button>

      {aberto ? (
        <div
          className="absolute right-0 z-30 mt-1 w-56 overflow-hidden rounded-lg border border-slate-200 bg-white text-sm shadow-lg"
          role="dialog"
          aria-label={ariaLabel}
        >
          <div className="max-h-64 overflow-y-auto py-1">
            {incluirTodos ? (
              <label className="flex cursor-pointer items-center gap-2 px-3 py-2 font-semibold text-slate-900 hover:bg-slate-50">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                  checked={todosSelecionados}
                  onChange={alternarTodos}
                />
                <span>{rotuloTodos}</span>
              </label>
            ) : null}

            {opcoes.map((opcao) => (
              <label
                key={opcao.valor}
                className="flex cursor-pointer items-center gap-2 px-3 py-2 font-medium text-slate-800 hover:bg-slate-50"
              >
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                  checked={
                    !todosSelecionados && valoresPendentes.includes(opcao.valor)
                  }
                  onChange={() => alternarValor(opcao.valor)}
                />
                <span className="truncate">{opcao.rotulo}</span>
              </label>
            ))}
          </div>

          <div className="border-t border-slate-200 bg-white p-2">
            <Button type="button" size="sm" fullWidth onClick={aplicarSelecao}>
              Aplicar seleção
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function MetaIndicador({
  titulo,
  valor,
  apoio,
  destaque
}: {
  titulo: string;
  valor: string;
  apoio: string;
  destaque?: string;
}) {
  return (
    <div className="min-h-[70px] rounded-2xl border border-slate-200 bg-white px-4 py-3">
      <p className="text-[11px] font-bold uppercase tracking-widest text-slate-500">
        {titulo}
      </p>
      <p className={`mt-1 text-lg font-extrabold leading-none ${destaque || 'text-slate-950'}`}>
        {valor}
      </p>
      <p className="mt-1 truncate text-[11px] font-medium text-slate-500">
        {apoio}
      </p>
    </div>
  );
}

function MetasResumo({ metas }: { metas: FunilMetasResumo }) {
  return (
    <div className="mb-3 rounded-2xl border border-slate-200 bg-slate-50 p-3">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MetaIndicador
          titulo="Meta global"
          valor={formatarMoeda(metas.metaGlobal)}
          apoio="Soma das metas dos vendedores"
        />
        <MetaIndicador
          titulo="Realizado"
          valor={formatarMoeda(metas.realizadoGlobal)}
          apoio="Orçamentos fechados"
        />
        <MetaIndicador
          titulo="Atingimento"
          valor={formatarPercentual(metas.percentualGlobal)}
          apoio="Realizado dividido pela meta"
          destaque={
            metas.percentualGlobal >= 100 ? 'text-green-700' : 'text-slate-950'
          }
        />
        <MetaIndicador
          titulo="Saldo"
          valor={formatarMoeda(metas.saldoGlobal)}
          apoio={metas.saldoGlobal >= 0 ? 'Acima da meta' : 'Faltante'}
          destaque={classeSaldo(metas.saldoGlobal)}
        />
      </div>
    </div>
  );
}

function FunilStatusCard({ item }: { item: FunilOrcamentoResumoStatus }) {
  const visual = STATUS_VISUAL[item.status];
  const descricaoPercentual =
    item.status === 'P' ? 'da meta global' : 'do volume financeiro';

  return (
    <article
      className={`h-[58px] rounded-2xl border ${visual.borda} ${visual.fundo} px-4 py-2`}
      aria-label={`${item.titulo}: ${formatarMoeda(
        item.valorTotal
      )}, ${formatarNumero(item.quantidadeOrcamentos)} orçamento(s), ${item.percentual}% ${descricaoPercentual}`}
    >
      <div className="flex h-full items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 className={`truncate text-xs font-bold uppercase tracking-wide ${visual.texto}`}>
            {item.titulo}
          </h3>
          <p className="truncate text-[11px] font-medium text-slate-500">
            {formatarNumero(item.quantidadeOrcamentos)} orçamento(s)
          </p>
        </div>

        <div className="shrink-0 text-right">
          <p className="text-base font-extrabold leading-none text-slate-900">
            {formatarMoeda(item.valorTotal)}
          </p>
          <p className="mt-1 text-[11px] font-bold text-slate-500">
            {item.percentual}%{item.status === 'P' ? ' da meta' : ''}
          </p>
        </div>
      </div>
    </article>
  );
}

function FunilBarra({
  item,
  metaGlobal,
  baseCancelados
}: {
  item: FunilOrcamentoResumoStatus;
  metaGlobal: number;
  baseCancelados: number;
}) {
  const visual = STATUS_VISUAL[item.status];
  const cancelados = item.status === 'C';
  const basePercentual = cancelados ? baseCancelados : metaGlobal;
  const percentual =
    basePercentual > 0
      ? Math.round((item.valorTotal / basePercentual) * 100)
      : 0;
  const largura = Math.min(Math.max(percentual, 0), 100);
  const descricaoPercentual = cancelados
    ? 'dos orçados + fechados'
    : 'da meta';

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-3 text-xs font-bold text-slate-700">
        <span>{item.titulo}</span>
        <span>
          {formatarMoeda(item.valorTotal)} · {formatarNumero(item.quantidadeOrcamentos)} orçamento(s) · {percentual}% {descricaoPercentual}
        </span>
      </div>
      <div className="h-3 overflow-hidden rounded-full bg-slate-100">
        <div
          className={`h-full rounded-full ${visual.barra}`}
          style={{ width: `${largura}%` }}
          aria-hidden="true"
        />
      </div>
    </div>
  );
}

function LinhaMetaVendedor({
  item,
  selecionado,
  onSelecionar
}: {
  item: FunilMetaVendedor;
  selecionado: boolean;
  onSelecionar: () => void;
}) {
  const largura = Math.min(Math.max(item.percentual, item.realizado > 0 ? 4 : 0), 100);
  const estadosOrdenados = [...item.estados].sort((estadoA, estadoB) =>
    estadoA.localeCompare(estadoB, 'pt-BR')
  );

  return (
    <tr
      className={`border-b border-slate-100 last:border-0 ${
        selecionado ? 'bg-blue-50' : 'hover:bg-slate-50'
      }`}
    >
      <td className="px-4 py-3">
        <button
          type="button"
          className="flex w-full items-center gap-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
          aria-expanded={selecionado}
          title="Exibir orçamentos fechados"
          onClick={onSelecionar}
        >
          <span
            className="w-3 shrink-0 text-sm font-bold text-slate-500"
            aria-hidden="true"
          >
            {selecionado ? '⌄' : '›'}
          </span>
          <span className="min-w-0">
            <span className="block font-bold text-slate-900">
              {item.vendedorEmail}
            </span>
            <span className="mt-1 block text-[11px] font-medium text-slate-500">
              Seg.:{' '}
              {item.segmentos.length ? item.segmentos.join(', ') : 'Todos'} · UF:{' '}
              {estadosOrdenados.length ? estadosOrdenados.join(', ') : 'Todos'}
            </span>
          </span>
        </button>
      </td>
      <td className="px-4 py-3 text-right font-semibold text-slate-700">
        {formatarMoeda(item.meta)}
      </td>
      <td className="px-4 py-3 text-right font-semibold text-slate-700">
        {formatarMoeda(item.realizado)}
      </td>
      <td className="px-4 py-3 text-right font-semibold text-amber-700">
        {formatarMoeda(item.previsto)}
      </td>
      <td className="px-4 py-3">
        <div className="flex items-center justify-end gap-2">
          <div className="h-2 w-24 overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full rounded-full ${
                item.percentual >= 100 ? 'bg-green-700' : 'bg-amber-600'
              }`}
              style={{ width: `${largura}%` }}
              aria-hidden="true"
            />
          </div>
          <span className="w-12 text-right text-xs font-extrabold text-slate-700">
            {formatarPercentual(item.percentual)}
          </span>
        </div>
      </td>
      <td className={`px-4 py-3 text-right font-bold ${classeSaldo(item.saldo)}`}>
        {formatarMoeda(item.saldo)}
      </td>
    </tr>
  );
}

function DetalheOrcamentosVendedor({
  vendedor,
  onFechar,
  onSelecionarCliente,
  onSelecionarOrcamento
}: {
  vendedor: FunilMetaVendedor;
  onFechar: () => void;
  onSelecionarCliente: (clienteId: string) => void;
  onSelecionarOrcamento: (
    clienteId: string,
    numeroOrcamento: string
  ) => void;
}) {
  return (
    <div className="border-y border-slate-200 bg-slate-50">
      <div className="flex items-start justify-between gap-3 px-4 py-3">
        <div>
          <h4 className="text-sm font-extrabold text-slate-900">
            Orçamentos fechados
          </h4>
          <p className="mt-1 text-xs font-medium text-slate-500">
            {vendedor.vendedorEmail} ·{' '}
            {formatarNumero(vendedor.orcamentosFechados.length)} orçamento(s)
          </p>
        </div>
        <button
          type="button"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-white text-lg text-slate-600 shadow-sm hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          title="Fechar detalhamento"
          aria-label="Fechar detalhamento dos orçamentos"
          onClick={onFechar}
        >
          ×
        </button>
      </div>

      {vendedor.orcamentosFechados.length > 0 ? (
        <div className="max-h-80 overflow-auto border-t border-slate-200 bg-white">
          <table className="w-full min-w-[820px] text-sm">
            <caption className="sr-only">
              Orçamentos fechados de {vendedor.vendedorEmail} no período
              filtrado.
            </caption>
            <thead className="sticky top-0 border-b border-slate-200 bg-white text-xs text-slate-500">
              <tr>
                <th scope="col" className="px-4 py-2 text-left font-bold">
                  Orçamento
                </th>
                <th scope="col" className="px-4 py-2 text-left font-bold">
                  Cliente
                </th>
                <th scope="col" className="px-4 py-2 text-left font-bold">
                  Segmento
                </th>
                <th scope="col" className="px-4 py-2 text-left font-bold">
                  UF
                </th>
                <th scope="col" className="px-4 py-2 text-left font-bold">
                  Fechamento
                </th>
                <th scope="col" className="px-4 py-2 text-right font-bold">
                  Valor
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {vendedor.orcamentosFechados.map((orcamento) => {
                const clienteId = orcamento.clienteId;

                return (
                  <tr key={orcamento.chave} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-bold text-slate-900">
                      {clienteId && orcamento.numeroOrcamento !== '-' ? (
                        <button
                          type="button"
                          className="font-bold text-slate-900 underline decoration-slate-300 underline-offset-4 hover:text-blue-700 hover:decoration-blue-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
                          title={`Abrir orçamento ${orcamento.numeroOrcamento}`}
                          onClick={() =>
                            onSelecionarOrcamento(
                              clienteId,
                              orcamento.numeroOrcamento
                            )
                          }
                        >
                          {orcamento.numeroOrcamento}
                        </button>
                      ) : (
                        orcamento.numeroOrcamento
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {clienteId ? (
                        <button
                          type="button"
                          className="text-left text-slate-700 underline decoration-slate-300 underline-offset-4 hover:text-blue-700 hover:decoration-blue-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
                          title={`Abrir cliente ${orcamento.cliente}`}
                          onClick={() => onSelecionarCliente(clienteId)}
                        >
                          {orcamento.cliente}
                        </button>
                      ) : (
                        orcamento.cliente
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {orcamento.segmento}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {orcamento.estado}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {formatarData(orcamento.dataFechamento)}
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-slate-900">
                      {formatarMoeda(orcamento.valor)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot className="sticky bottom-0 border-t border-slate-200 bg-slate-50">
              <tr>
                <td
                  colSpan={5}
                  className="px-4 py-2 text-right text-xs font-bold uppercase text-slate-500"
                >
                  Total realizado
                </td>
                <td className="px-4 py-2 text-right font-extrabold text-slate-900">
                  {formatarMoeda(vendedor.realizado)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      ) : (
        <p className="border-t border-slate-200 bg-white px-4 py-4 text-sm font-medium text-slate-500">
          Nenhum orçamento fechado para este vendedor no período filtrado.
        </p>
      )}
    </div>
  );
}

function MetasPorVendedor({
  metas,
  onSelecionarCliente,
  onSelecionarOrcamento
}: {
  metas: FunilMetasResumo;
  onSelecionarCliente: (clienteId: string) => void;
  onSelecionarOrcamento: (
    clienteId: string,
    numeroOrcamento: string
  ) => void;
}) {
  const [vendedorSelecionado, setVendedorSelecionado] = useState<string | null>(
    null
  );

  if (metas.vendedores.length === 0) {
    return (
      <p className="mt-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2 text-sm font-medium text-slate-500">
        Nenhuma meta por vendedor encontrada para os filtros atuais.
      </p>
    );
  }

  return (
    <div className="mt-3 overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <div className="border-b border-slate-200 bg-slate-50 px-4 py-3">
        <h3 className="text-xs font-extrabold uppercase tracking-widest text-slate-700">
          Meta por vendedor
        </h3>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[900px] text-sm">
          <caption className="sr-only">
            Relação de metas, realizado, previsto e atingimento por vendedor.
          </caption>
          <thead className="border-b border-slate-200 bg-white text-xs text-slate-500">
            <tr>
              <th scope="col" className="px-4 py-2 text-left font-bold">
                Vendedor
              </th>
              <th scope="col" className="px-4 py-2 text-right font-bold">
                Meta
              </th>
              <th scope="col" className="px-4 py-2 text-right font-bold">
                Realizado
              </th>
              <th scope="col" className="px-4 py-2 text-right font-bold">
                Previsto
              </th>
              <th scope="col" className="px-4 py-2 text-right font-bold">
                Ating.
              </th>
              <th scope="col" className="px-4 py-2 text-right font-bold">
                Saldo
              </th>
            </tr>
          </thead>
          <tbody>
            {metas.vendedores.map((item) => {
              const selecionado = item.vendedorEmail === vendedorSelecionado;

              return (
                <Fragment key={item.vendedorEmail}>
                  <LinhaMetaVendedor
                    item={item}
                    selecionado={selecionado}
                    onSelecionar={() =>
                      setVendedorSelecionado((emailAtual) =>
                        emailAtual === item.vendedorEmail
                          ? null
                          : item.vendedorEmail
                      )
                    }
                  />
                  {selecionado ? (
                    <tr>
                      <td colSpan={6} className="p-0">
                        <DetalheOrcamentosVendedor
                          vendedor={item}
                          onFechar={() => setVendedorSelecionado(null)}
                          onSelecionarCliente={onSelecionarCliente}
                          onSelecionarOrcamento={onSelecionarOrcamento}
                        />
                      </td>
                    </tr>
                  ) : null}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function FunilOrcamentos({
  isAdmin,
  refreshKey = 0,
  onSelecionarCliente,
  onSelecionarOrcamento
}: FunilOrcamentosProps) {
  const {
    resumo,
    opcoes,
    filtros,
    loading,
    error,
    setFiltroArea,
    setFiltroPeriodos,
    setFiltroMeses,
    carregarFunilOrcamentos
  } = useFunilOrcamentos(isAdmin, refreshKey);
  const opcoesPeriodos = opcoes.periodos.map((periodo) => ({
    valor: periodo,
    rotulo: periodo
  }));
  const opcoesMeses = [...opcoes.meses]
    .sort((a, b) => Number(a) - Number(b))
    .map((mes) => ({
      valor: mes,
      rotulo: FILTROS_FUNIL_ORCAMENTOS.MESES_NOMES[mes] || mes
    }));
  const indicadoresVisiveis = resumo.status.filter(
    (item) => item.status !== 'B'
  );
  const baseCancelados = resumo.status
    .filter((item) => item.status === 'A' || item.status === 'B')
    .reduce((total, item) => total + item.valorTotal, 0);

  if (loading && resumo.totalOrcamentos === 0) {
    return (
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <LoadingSpinner label="Carregando funil comercial..." />
      </section>
    );
  }

  return (
    <section
      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
      aria-labelledby="funil-orcamentos-titulo"
    >
      <div className="mb-3 flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h2
            id="funil-orcamentos-titulo"
            className="text-sm font-extrabold uppercase tracking-widest text-slate-800"
          >
            Funil comercial
          </h2>
          <p className="text-xs font-medium text-slate-500">
            Volume financeiro
          </p>
        </div>

        <div className="grid gap-2 sm:grid-cols-[170px_170px_170px_auto] sm:items-end">
          <label className="block">
            <span className="mb-1 block text-[11px] font-bold uppercase tracking-widest text-slate-500">
              Área
            </span>
            <select
              className="h-[30px] w-full rounded-lg border border-slate-300 bg-white px-[10px] py-0 text-sm font-semibold text-slate-900 shadow-sm outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200"
              value={filtros.area}
              onChange={(event) => setFiltroArea(event.target.value)}
              aria-label="Filtrar funil por área, coluna P ramo"
            >
              <option value={FILTROS_FUNIL_ORCAMENTOS.TODAS_AREAS}>
                Todas
              </option>
              {opcoes.areas.map((area) => (
                <option key={area} value={area}>
                  {area}
                </option>
              ))}
            </select>
          </label>

          <FiltroMultiplo
            label="Ano"
            ariaLabel="Filtrar funil por um ou mais anos"
            valores={filtros.periodos}
            opcoes={opcoesPeriodos}
            valorTodos={FILTROS_FUNIL_ORCAMENTOS.TODOS_PERIODOS}
            rotuloTodos="Todos"
            incluirTodos={isAdmin}
            onChange={setFiltroPeriodos}
          />

          <FiltroMultiplo
            label="Mês"
            ariaLabel="Filtrar funil por um ou mais meses"
            valores={filtros.meses}
            opcoes={opcoesMeses}
            valorTodos={FILTROS_FUNIL_ORCAMENTOS.TODOS_MESES}
            rotuloTodos="Todos"
            onChange={setFiltroMeses}
          />

          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={carregarFunilOrcamentos}
            loading={loading}
            loadingText="Atualizando..."
          >
            Atualizar funil
          </Button>
        </div>
      </div>

      {error ? (
        <div
          className="mb-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700"
          role="alert"
        >
          Não foi possível atualizar o funil agora. Detalhe: {error}
        </div>
      ) : null}

      <MetasResumo metas={resumo.metas} />

      <div className="mb-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {indicadoresVisiveis.map((item) => (
          <FunilStatusCard key={item.status} item={item} />
        ))}
        <div className="h-[58px] rounded-2xl border border-slate-200 bg-white px-4 py-2">
          <div className="flex h-full items-center justify-between gap-3">
            <div className="min-w-0">
              <h3 className="truncate text-xs font-bold uppercase tracking-wide text-slate-600">
                Total analisado
              </h3>
              <p className="truncate text-[11px] font-medium text-slate-500">
                {formatarNumero(resumo.totalOrcamentos)} orçamento(s)
              </p>
            </div>
            <p className="shrink-0 text-base font-extrabold leading-none text-slate-900">
              {formatarMoeda(resumo.valorTotal)}
            </p>
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
        <div className="space-y-3">
          {resumo.status.map((item) => (
            <FunilBarra
              key={item.status}
              item={item}
              metaGlobal={resumo.metas.metaGlobal}
              baseCancelados={baseCancelados}
            />
          ))}
        </div>
      </div>

      <MetasPorVendedor
        metas={resumo.metas}
        onSelecionarCliente={onSelecionarCliente}
        onSelecionarOrcamento={onSelecionarOrcamento}
      />

      {resumo.totalOrcamentos === 0 && !error ? (
        <p className="mt-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2 text-sm font-medium text-amber-800">
          Nenhum orçamento encontrado para os filtros atuais.
        </p>
      ) : null}
    </section>
  );
}



