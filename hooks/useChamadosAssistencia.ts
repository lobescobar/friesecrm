import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import type {
  ChamadoAssistenciaTecnica,
  StatusChamadoAssistencia,
  TipoChamadoAssistencia
} from '../types';

export type DadosChamadoAssistencia = {
  cliente_id: string;
  tipo: TipoChamadoAssistencia;
  status: StatusChamadoAssistencia;
  titulo: string;
  responsavel_email: string | null;
  data_prevista: string | null;
  orcamento_numero: string | null;
  item_numero: string | null;
  dados: Record<string, string | boolean>;
  conclusao: Record<string, string | boolean>;
  observacoes: string | null;
};

const SELECT_CHAMADO = `
  *,
  clientes!inner(empresa, nome_fantasia, codigo_cliente)
`;

export function useChamadosAssistencia(
  usuarioId: string,
  usuarioEmail: string
) {
  const [chamados, setChamados] = useState<ChamadoAssistenciaTecnica[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    setCarregando(true);
    const { data, error } = await supabase
      .from('chamados_assistencia_tecnica')
      .select(SELECT_CHAMADO)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Erro ao carregar chamados técnicos:', error);
      setErro('Não foi possível carregar os chamados técnicos.');
      setChamados([]);
    } else {
      setErro(null);
      setChamados((data || []) as unknown as ChamadoAssistenciaTecnica[]);
    }
    setCarregando(false);
  }, []);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      void carregar();
    }, 0);

    return () => window.clearTimeout(timeoutId);
  }, [carregar]);

  const criar = async (dados: DadosChamadoAssistencia) => {
    setSalvando(true);
    setErro(null);

    const { data, error } = await supabase
      .from('chamados_assistencia_tecnica')
      .insert({
        ...dados,
        status: 'aberto',
        solicitante_id: usuarioId,
        solicitante_email: usuarioEmail.trim().toLowerCase()
      })
      .select(SELECT_CHAMADO)
      .single();

    if (error) {
      setSalvando(false);
      console.error('Erro ao abrir chamado técnico:', error);
      setErro('Não foi possível abrir o chamado técnico.');
      return null;
    }

    const chamado = data as unknown as ChamadoAssistenciaTecnica;
    setChamados((atuais) => [chamado, ...atuais]);

    try {
      const { data: sessao } = await supabase.auth.getSession();
      const token = sessao.session?.access_token;

      if (!token) {
        throw new Error('Sessão não encontrada para enviar o alerta.');
      }

      const resposta = await fetch('/api/assistencia/notificar-abertura', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ chamadoId: chamado.id })
      });
      const resultado = (await resposta.json()) as { error?: string };

      if (!resposta.ok) {
        throw new Error(
          resultado.error || 'Falha ao enviar o alerta ao responsável.'
        );
      }
    } catch (error) {
      console.error('Erro ao alertar responsável pelo chamado:', error);
      setErro(
        'Chamado criado, mas não foi possível enviar o alerta ao responsável.'
      );
    }

    setSalvando(false);
    return chamado;
  };

  const atualizar = async (
    id: string,
    dados: Partial<DadosChamadoAssistencia> &
      Partial<
        Pick<
          ChamadoAssistenciaTecnica,
          'concluido_em' | 'concluido_por' | 'concluido_por_email'
        >
      >
  ) => {
    setSalvando(true);
    setErro(null);

    const { data, error } = await supabase
      .from('chamados_assistencia_tecnica')
      .update(dados)
      .eq('id', id)
      .select(SELECT_CHAMADO)
      .single();

    setSalvando(false);
    if (error) {
      console.error('Erro ao atualizar chamado técnico:', error);
      setErro('Não foi possível atualizar o chamado técnico.');
      return null;
    }

    const chamado = data as unknown as ChamadoAssistenciaTecnica;
    setChamados((atuais) =>
      atuais.map((item) => (item.id === chamado.id ? chamado : item))
    );
    return chamado;
  };

  const concluir = async (
    chamado: ChamadoAssistenciaTecnica,
    dados: DadosChamadoAssistencia
  ) => {
    const concluido = await atualizar(chamado.id, {
      ...dados,
      status: 'concluido',
      concluido_em: new Date().toISOString(),
      concluido_por: usuarioId,
      concluido_por_email: usuarioEmail.trim().toLowerCase()
    });

    if (!concluido) return { chamado: null, aviso: null };

    const { data: sessao } = await supabase.auth.getSession();
    const token = sessao.session?.access_token;

    if (!token) {
      return {
        chamado: concluido,
        aviso: 'Chamado concluído, mas a confirmação por e-mail não pôde ser enviada.'
      };
    }

    try {
      const resposta = await fetch('/api/assistencia/concluir', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ chamadoId: chamado.id })
      });
      const resultado = (await resposta.json()) as { error?: string };

      if (!resposta.ok) {
        throw new Error(resultado.error || 'Falha ao enviar confirmação.');
      }

      await carregar();
      return { chamado: concluido, aviso: null };
    } catch (error) {
      console.error('Erro ao confirmar conclusão para Vendas:', error);
      return {
        chamado: concluido,
        aviso: 'Chamado concluído. A confirmação por e-mail ficou pendente.'
      };
    }
  };

  return {
    chamados,
    carregando,
    salvando,
    erro,
    carregar,
    criar,
    atualizar,
    concluir
  };
}
