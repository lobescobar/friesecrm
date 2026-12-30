import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import type {
  AcaoChamadoAssistencia,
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

export type DadosAcaoChamadoAssistencia = {
  descricao: string;
  responsavel_email: string;
  data_prevista: string | null;
};

const SELECT_CHAMADO = `
  *,
  clientes!inner(empresa, nome_fantasia, codigo_cliente),
  acoes:chamados_assistencia_acoes(*)
`;

async function notificarResponsavelAcao(acaoId: string) {
  const { data: sessao } = await supabase.auth.getSession();
  const token = sessao.session?.access_token;

  if (!token) {
    throw new Error('Sessão não encontrada para enviar o alerta.');
  }

  const resposta = await fetch('/api/assistencia/notificar-acao', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ acaoId })
  });
  const resultado = (await resposta.json()) as { error?: string };

  if (!resposta.ok) {
    throw new Error(
      resultado.error || 'Falha ao enviar o alerta ao responsável.'
    );
  }
}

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
    let chamadoCriado = chamado;

    try {
      const descricao = String(dados.dados.acao || '').trim();
      const responsavel = dados.responsavel_email?.trim().toLowerCase() || '';

      if (descricao && responsavel) {
        const { data: acao, error: erroAcao } = await supabase
          .from('chamados_assistencia_acoes')
          .insert({
            chamado_id: chamado.id,
            descricao,
            responsavel_email: responsavel,
            data_prevista: dados.data_prevista,
            criado_por: usuarioId,
            criado_por_email: usuarioEmail.trim().toLowerCase()
          })
          .select('*')
          .single();

        if (erroAcao || !acao) {
          throw erroAcao || new Error('Não foi possível registrar a ação.');
        }

        chamadoCriado = {
          ...chamado,
          acoes: [acao as AcaoChamadoAssistencia]
        };
        await notificarResponsavelAcao(acao.id);
      }
    } catch (error) {
      console.error('Erro ao registrar ou alertar a primeira ação:', error);
      setErro(
        'Chamado criado, mas a ação ou seu alerta ficou pendente.'
      );
    }

    setChamados((atuais) => [chamadoCriado, ...atuais]);
    setSalvando(false);
    return chamadoCriado;
  };

  const atualizar = async (
    id: string,
    dados: Partial<DadosChamadoAssistencia> &
      Partial<
        Pick<
          ChamadoAssistenciaTecnica,
          'concluido_em' | 'concluido_por' | 'concluido_por_email'
        >
      >,
    conclusaoEsperada?: string
  ) => {
    setSalvando(true);
    setErro(null);

    const consulta = supabase
      .from('chamados_assistencia_tecnica')
      .update(dados)
      .eq('id', id);
    if (conclusaoEsperada) {
      consulta.eq('status', 'concluido').eq('concluido_em', conclusaoEsperada);
    } else {
      consulta.neq('status', 'concluido');
    }
    const { data, error } = await consulta.select(SELECT_CHAMADO).single();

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

  const adicionarAcao = async (
    chamado: ChamadoAssistenciaTecnica,
    dadosAcao: DadosAcaoChamadoAssistencia
  ) => {
    setSalvando(true);
    setErro(null);

    const { data: acao, error: erroAcao } = await supabase
      .from('chamados_assistencia_acoes')
      .insert({
        chamado_id: chamado.id,
        descricao: dadosAcao.descricao.trim(),
        responsavel_email: dadosAcao.responsavel_email.trim().toLowerCase(),
        data_prevista: dadosAcao.data_prevista,
        criado_por: usuarioId,
        criado_por_email: usuarioEmail.trim().toLowerCase()
      })
      .select('*')
      .single();

    if (erroAcao || !acao) {
      setSalvando(false);
      console.error('Erro ao adicionar ação ao chamado:', erroAcao);
      setErro('Não foi possível adicionar a nova ação.');
      return null;
    }

    const { data, error: erroChamado } = await supabase
      .from('chamados_assistencia_tecnica')
      .update({
        conclusao: chamado.conclusao,
        responsavel_email: dadosAcao.responsavel_email.trim().toLowerCase(),
        data_prevista: dadosAcao.data_prevista,
        dados: {
          ...(chamado.dados || {}),
          acao: dadosAcao.descricao.trim()
        }
      })
      .eq('id', chamado.id)
      .select(SELECT_CHAMADO)
      .single();

    if (erroChamado || !data) {
      setSalvando(false);
      console.error('Erro ao atualizar a ação atual do chamado:', erroChamado);
      setErro('A ação foi registrada, mas o resumo do chamado não foi atualizado.');
      await carregar();
      return null;
    }

    const chamadoAtualizado = data as unknown as ChamadoAssistenciaTecnica;
    setChamados((atuais) =>
      atuais.map((item) =>
        item.id === chamadoAtualizado.id ? chamadoAtualizado : item
      )
    );

    try {
      await notificarResponsavelAcao(acao.id);
    } catch (error) {
      console.error('Erro ao alertar responsável pela nova ação:', error);
      setErro(
        'Ação registrada, mas não foi possível enviar o alerta ao responsável.'
      );
    }

    setSalvando(false);
    return chamadoAtualizado;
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
    adicionarAcao,
    concluir
  };
}
