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

    const corpo = (await request.json()) as { chamadoId?: string };
    const chamadoId = corpo.chamadoId?.trim() || '';

    if (!/^[0-9a-f-]{36}$/i.test(chamadoId)) {
      return NextResponse.json(
        { error: 'Chamado inválido.' },
        { status: 400 }
      );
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

    const { data: chamado, error: erroChamado } = await supabase
      .from('chamados_assistencia_tecnica')
      .select(`
        id, numero_chamado, tipo, titulo, solicitante_id, solicitante_email,
        responsavel_email, data_prevista, dados,
        alerta_responsavel_enviado_em,
        clientes!inner(empresa, nome_fantasia, codigo_cliente)
      `)
      .eq('id', chamadoId)
      .eq('solicitante_id', user.id)
      .single();

    if (erroChamado || !chamado) {
      return NextResponse.json(
        { error: 'Chamado não encontrado ou fora da sua alçada.' },
        { status: 404 }
      );
    }

    if (chamado.alerta_responsavel_enviado_em) {
      return NextResponse.json({ ok: true, duplicado: true });
    }

    const responsavel = chamado.responsavel_email?.trim().toLowerCase() || '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(responsavel)) {
      return NextResponse.json(
        { error: 'O chamado não possui um responsável válido.' },
        { status: 409 }
      );
    }

    const clienteRelacao = Array.isArray(chamado.clientes)
      ? chamado.clientes[0]
      : chamado.clientes;
    const cliente =
      clienteRelacao?.nome_fantasia || clienteRelacao?.empresa || 'Cliente';
    const tipo = obterTipoChamado(chamado.tipo as TipoChamadoAssistencia);
    const dados = (chamado.dados || {}) as Record<string, unknown>;
    const acao = String(dados.acao || '').trim() || 'Não informada';

    const corpoEmail = [
      'Um novo chamado de Assistência Técnica / Engenharia foi atribuído a você.',
      '',
      `Chamado: ${chamado.numero_chamado}`,
      `Cliente: ${cliente}`,
      `Ocorrência: ${tipo.rotulo}`,
      `Descrição: ${chamado.titulo}`,
      `Ação: ${acao}`,
      `Prazo: ${formatarDataHora(chamado.data_prevista)}`,
      `Solicitado por: ${chamado.solicitante_email}`,
      '',
      'CRM Friese'
    ].join('\n');

    await enviarEmailMicrosoft365({
      destinatarios: [responsavel],
      assunto: `${chamado.numero_chamado} - Nova ação técnica - ${cliente}`,
      corpo: corpoEmail,
      nomeRemetente: 'CRM Friese'
    });

    const enviadoEm = new Date().toISOString();
    const { error: erroAtualizacao } = await supabase
      .from('chamados_assistencia_tecnica')
      .update({ alerta_responsavel_enviado_em: enviadoEm })
      .eq('id', chamado.id)
      .is('alerta_responsavel_enviado_em', null);

    if (erroAtualizacao) throw erroAtualizacao;

    return NextResponse.json({ ok: true, enviadoEm });
  } catch (error) {
    console.error('Erro ao alertar responsável pelo chamado técnico:', error);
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
