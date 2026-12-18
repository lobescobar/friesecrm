'use client';

import { useEffect, useState } from 'react';
import { supabase } from '../../../lib/supabase';
import type { ClienteHistoricoOcorrencia } from '../../../types';
import Button from '../../ui/Button';

type ClienteHistoricoOcorrenciasProps = {
  clienteId: string;
  isAdmin: boolean;
  usuarioId: string;
  usuarioEmail: string;
};

function formatarData(valor: string) {
  const data = new Date(valor);
  if (Number.isNaN(data.getTime())) return valor;

  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    dateStyle: 'short',
    timeStyle: 'short'
  }).format(data);
}

export default function ClienteHistoricoOcorrencias({
  clienteId,
  isAdmin,
  usuarioId,
  usuarioEmail
}: ClienteHistoricoOcorrenciasProps) {
  const [ocorrencias, setOcorrencias] = useState<ClienteHistoricoOcorrencia[]>([]);
  const [novaOcorrencia, setNovaOcorrencia] = useState('');
  const [edicaoId, setEdicaoId] = useState<string | null>(null);
  const [textoEdicao, setTextoEdicao] = useState('');
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [mensagem, setMensagem] = useState<string | null>(null);

  useEffect(() => {
    let ativo = true;

    const carregar = async () => {
      setCarregando(true);
      const { data, error } = await supabase
        .from('clientes_historico_ocorrencias')
        .select('*')
        .eq('cliente_id', clienteId)
        .order('created_at', { ascending: false });

      if (!ativo) return;

      if (error) {
        console.error('Erro ao carregar histórico do cliente:', error);
        setMensagem('Não foi possível carregar o histórico do cliente.');
        setOcorrencias([]);
      } else {
        setMensagem(null);
        setOcorrencias((data || []) as ClienteHistoricoOcorrencia[]);
      }
      setCarregando(false);
    };

    void carregar();

    return () => {
      ativo = false;
    };
  }, [clienteId]);

  const adicionar = async () => {
    const descricao = novaOcorrencia.trim();
    if (descricao.length < 3) {
      setMensagem('Descreva a ocorrência antes de registrar.');
      return;
    }

    setSalvando(true);
    setMensagem(null);
    const { data, error } = await supabase
      .from('clientes_historico_ocorrencias')
      .insert({
        cliente_id: clienteId,
        descricao,
        criado_por: usuarioId || null,
        criado_por_email: usuarioEmail.trim().toLowerCase() || null
      })
      .select()
      .single();

    setSalvando(false);
    if (error) {
      console.error('Erro ao registrar ocorrência do cliente:', error);
      setMensagem('Não foi possível registrar a ocorrência.');
      return;
    }

    setOcorrencias((atuais) => [
      data as ClienteHistoricoOcorrencia,
      ...atuais
    ]);
    setNovaOcorrencia('');
    setMensagem('Ocorrência registrada.');
  };

  const iniciarEdicao = (ocorrencia: ClienteHistoricoOcorrencia) => {
    setEdicaoId(ocorrencia.id);
    setTextoEdicao(ocorrencia.descricao);
    setMensagem(null);
  };

  const cancelarEdicao = () => {
    setEdicaoId(null);
    setTextoEdicao('');
  };

  const salvarEdicao = async () => {
    if (!edicaoId || !isAdmin) return;
    const descricao = textoEdicao.trim();

    if (descricao.length < 3) {
      setMensagem('A ocorrência deve ter ao menos 3 caracteres.');
      return;
    }

    setSalvando(true);
    setMensagem(null);
    const { data, error } = await supabase
      .from('clientes_historico_ocorrencias')
      .update({ descricao })
      .eq('id', edicaoId)
      .select()
      .single();

    setSalvando(false);
    if (error) {
      console.error('Erro ao editar ocorrência do cliente:', error);
      setMensagem('Somente administradores podem editar ocorrências salvas.');
      return;
    }

    const atualizada = data as ClienteHistoricoOcorrencia;
    setOcorrencias((atuais) =>
      atuais.map((item) => (item.id === atualizada.id ? atualizada : item))
    );
    cancelarEdicao();
    setMensagem('Ocorrência atualizada.');
  };

  return (
    <div className="space-y-4">
      <div>
        <label htmlFor="nova-ocorrencia-cliente">
          <span className="mb-1 block text-[10px] font-bold uppercase tracking-widest text-slate-400">
            Nova ocorrência
          </span>
          <textarea
            id="nova-ocorrencia-cliente"
            rows={4}
            maxLength={5000}
            value={novaOcorrencia}
            onChange={(event) => setNovaOcorrencia(event.target.value)}
            placeholder="Registre uma nova informação no histórico do cliente"
            className="w-full resize-y rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
          />
        </label>
        <div className="mt-2 flex justify-end">
          <Button
            onClick={adicionar}
            loading={salvando && !edicaoId}
            loadingText="Registrando..."
            disabled={!novaOcorrencia.trim()}
          >
            Registrar ocorrência
          </Button>
        </div>
      </div>

      {mensagem ? (
        <p className="text-sm text-slate-600" role="status">{mensagem}</p>
      ) : null}

      <div className="border-t border-slate-100 pt-4">
        <h5 className="text-xs font-extrabold uppercase text-slate-600">
          Histórico por data
        </h5>

        {carregando ? (
          <p className="mt-3 text-sm text-slate-500">Carregando histórico...</p>
        ) : ocorrencias.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">
            Nenhuma ocorrência registrada.
          </p>
        ) : (
          <div className="mt-3 space-y-3">
            {ocorrencias.map((ocorrencia) => (
              <article
                key={ocorrencia.id}
                className="rounded-xl border border-slate-200 bg-slate-50 p-4"
              >
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <time className="text-xs font-bold text-slate-600">
                      {formatarData(ocorrencia.created_at)}
                    </time>
                    {ocorrencia.criado_por_email ? (
                      <span className="ml-2 text-xs text-slate-500">
                        {ocorrencia.criado_por_email}
                      </span>
                    ) : null}
                  </div>
                  {isAdmin && edicaoId !== ocorrencia.id ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => iniciarEdicao(ocorrencia)}
                    >
                      Editar
                    </Button>
                  ) : null}
                </div>

                {edicaoId === ocorrencia.id ? (
                  <div className="mt-3">
                    <textarea
                      rows={4}
                      maxLength={5000}
                      value={textoEdicao}
                      onChange={(event) => setTextoEdicao(event.target.value)}
                      className="w-full resize-y rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                    <div className="mt-2 flex justify-end gap-2">
                      <Button variant="secondary" onClick={cancelarEdicao} disabled={salvando}>
                        Cancelar
                      </Button>
                      <Button onClick={salvarEdicao} loading={salvando} loadingText="Salvando...">
                        Salvar
                      </Button>
                    </div>
                  </div>
                ) : (
                  <p className="mt-3 whitespace-pre-wrap text-sm text-slate-800">
                    {ocorrencia.descricao}
                  </p>
                )}
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
