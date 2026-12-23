import { createClient } from '@supabase/supabase-js';
import { NextRequest, NextResponse } from 'next/server';
import { enviarEmailMicrosoft365 } from '../../../../lib/microsoftGraph';
import type { TipoChamadoAssistencia } from '../../../../types';
import { obterTipoChamado } from '../../../../utils/assistenciaTecnica';

export const runtime = 'nodejs';

function criarSupabaseAutenticado(token: string) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    throw new Error('Configuração pública do Supabase ausente no servidor.');
  }

  return createClient(url, anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false }
  });
}

function formatarDataHora(valor?: string | null) {
  if (!valor) return 'Não informado';

  const data = new Date(valor);
  if (Number.isNaN(data.getTime())) return 'Não informado';

  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    dateStyle: 'short',
    timeStyle: 'short'
  }).format(data);
}

export async function POST(request: NextRequest) {
  try {
    const autorizacao = request.headers.get('authorization');
    const token = autorizacao?.startsWith('Bearer ')
      ? autorizacao.slice(7)
      : '';

    if (!token) {
      return NextResponse.json(
        { error: 'Sessão não informada.' },
        { status: 401 }
      );
    }

    const corpo = (await request.json()) as { acaoId?: string };
    const acaoId = corpo.acaoId?.trim() || '';

    if (!/^[0-9a-f-]{36}$/i.test(acaoId)) {
      return NextResponse.json({ error: 'Ação inválida.' }, { status: 400 });
    }

    const supabase = criarSupabaseAutenticado(token);
    const {
      data: { user },
      error: erroUsuario
    } = await supabase.auth.getUser();

    if (erroUsuario || !user?.id || !user.email) {
      return NextResponse.json(
        { error: 'Sessão inválida ou expirada.' },
        { status: 401 }
      );
    }

    const { data: acao, error: erroAcao } = await supabase
      .from('chamados_assistencia_acoes')
      .select(`
        id, descricao, responsavel_email, data_prevista, criado_por,
        criado_por_email, alerta_enviado_em,
        chamados_assistencia_tecnica!inner(
          numero_chamado, tipo, titulo,
          clientes!inner(empresa, nome_fantasia)
        )
      `)
      .eq('id', acaoId)
      .eq('criado_por', user.id)
      .single();

    if (erroAcao || !acao) {
      return NextResponse.json(
        { error: 'Ação não encontrada ou fora da sua alçada.' },
        { status: 404 }
      );
    }

    if (acao.alerta_enviado_em) {
      return NextResponse.json({ ok: true, duplicado: true });
    }

    const responsavel = acao.responsavel_email?.trim().toLowerCase() || '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(responsavel)) {
      return NextResponse.json(
        { error: 'A ação não possui um responsável válido.' },
        { status: 409 }
      );
    }

    const chamadoRelacao = Array.isArray(acao.chamados_assistencia_tecnica)
      ? acao.chamados_assistencia_tecnica[0]
      : acao.chamados_assistencia_tecnica;
    const clienteRelacao = Array.isArray(chamadoRelacao?.clientes)
      ? chamadoRelacao.clientes[0]
      : chamadoRelacao?.clientes;
    const cliente =
      clienteRelacao?.nome_fantasia || clienteRelacao?.empresa || 'Cliente';
    const tipo = obterTipoChamado(
      chamadoRelacao?.tipo as TipoChamadoAssistencia
    );

    const corpoEmail = [
      'Uma nova ação de Assistência Técnica / Engenharia foi atribuída a você.',
      '',
      `Chamado: ${chamadoRelacao?.numero_chamado || '-'}`,
      `Cliente: ${cliente}`,
      `Ocorrência: ${tipo.rotulo}`,
      `Descrição do chamado: ${chamadoRelacao?.titulo || '-'}`,
      `Ação: ${acao.descricao}`,
      `Prazo: ${formatarDataHora(acao.data_prevista)}`,
      `Criada por: ${acao.criado_por_email}`,
      '',
      'CRM Friese'
    ].join('\n');

    await enviarEmailMicrosoft365({
      destinatarios: [responsavel],
      assunto: `${chamadoRelacao?.numero_chamado || 'Chamado'} - Nova ação - ${cliente}`,
      corpo: corpoEmail,
      nomeRemetente: 'CRM Friese'
    });

    const enviadoEm = new Date().toISOString();
    const { error: erroAtualizacao } = await supabase
      .from('chamados_assistencia_acoes')
      .update({ alerta_enviado_em: enviadoEm })
      .eq('id', acao.id)
      .is('alerta_enviado_em', null);

    if (erroAtualizacao) throw erroAtualizacao;

    return NextResponse.json({ ok: true, enviadoEm });
  } catch (error) {
    console.error('Erro ao alertar responsável pela ação técnica:', error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'Não foi possível enviar o alerta ao responsável.'
      },
      { status: 500 }
    );
  }
}
