'use client';

import { useEffect, useState } from 'react';
import { supabase } from '../../../lib/supabase';
import { classesStatus, obterRotuloStatus } from '../../../utils/assistenciaTecnica';
import type { ChamadoAssistenciaTecnica } from '../../../types';

type OcorrenciaCliente = Pick<
  ChamadoAssistenciaTecnica,
  'id' | 'numero_chamado' | 'titulo' | 'status'
>;

type ClienteOcorrenciasProps = {
  clienteId: string;
  onAbrirChamado: (chamadoId: string) => void;
};

export default function ClienteOcorrencias({
  clienteId,
  onAbrirChamado
}: ClienteOcorrenciasProps) {
  const [ocorrencias, setOcorrencias] = useState<OcorrenciaCliente[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    let ativo = true;

    const carregar = async () => {
      setCarregando(true);
      const { data, error } = await supabase
        .from('chamados_assistencia_tecnica')
        .select('id, numero_chamado, titulo, status')
        .eq('cliente_id', clienteId)
        .order('created_at', { ascending: false });

      if (!ativo) return;

      if (error) {
        console.error('Erro ao carregar ocorrências do cliente:', error);
        setErro('Não foi possível carregar as ocorrências técnicas.');
        setOcorrencias([]);
      } else {
        setErro(null);
        setOcorrencias((data || []) as OcorrenciaCliente[]);
      }
      setCarregando(false);
    };

    void carregar();

    return () => {
      ativo = false;
    };
  }, [clienteId]);

  return (
    <div className="mb-5 border-b border-slate-100 pb-5">
      <h5 className="text-xs font-extrabold uppercase text-slate-600">
        Ocorrências técnicas
      </h5>

      {carregando ? (
        <p className="mt-3 text-sm text-slate-500">Carregando ocorrências...</p>
      ) : erro ? (
        <p className="mt-3 text-sm text-red-700" role="alert">{erro}</p>
      ) : ocorrencias.length === 0 ? (
        <p className="mt-3 text-sm text-slate-500">
          Nenhuma ocorrência técnica registrada para este cliente.
        </p>
      ) : (
        <div className="mt-3 divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200">
          {ocorrencias.map((ocorrencia) => (
            <div
              key={ocorrencia.id}
              className="flex flex-wrap items-center gap-x-3 gap-y-2 bg-white px-4 py-3"
            >
              <button
                type="button"
                onClick={() => onAbrirChamado(ocorrencia.id)}
                className="w-fit font-extrabold text-slate-950 underline decoration-slate-300 underline-offset-4 transition hover:decoration-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
                aria-label={`Abrir chamado ${ocorrencia.numero_chamado}`}
              >
                {ocorrencia.numero_chamado}
              </button>
              <span className={`rounded-full border px-2 py-1 text-xs font-bold ${classesStatus(ocorrencia.status)}`}>
                {obterRotuloStatus(ocorrencia.status)}
              </span>
              <span className="min-w-0 flex-auto basis-44 break-words text-sm text-slate-700">{ocorrencia.titulo}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
