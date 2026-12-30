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

function formatarConclusao(
  conclusao: Record<string, unknown>,
  acoes: { id: string; descricao: string }[]
) {
  const linhas = Object.entries(conclusao)
    .filter(([, valor]) => valor !== null && valor !== undefined && String(valor).trim())
    .map(([chave, valor]) => {
      if (chave.startsWith('acao:')) {
        const acao = acoes.find(item => item.id === chave.slice(5));
        return `Ação: ${acao?.descricao ?? 'Registro anterior'}\nConclusão: ${String(valor)}`;
      }
      const rotulo = chave
        .split('_')
        .map((parte) => parte.charAt(0).toUpperCase() + parte.slice(1))
        .join(' ');
      return `${rotulo}: ${String(valor)}`;
    });

  return linhas.length ? linhas.join('\n') : 'Nenhuma conclusão de ação registrada.';
}

export async function POST(request: NextRequest) {
  try {
    const autorizacao = request.headers.get('authorization');
    const token = autorizacao?.startsWith('Bearer ')
      ? autorizacao.slice(7)
      : '';

    if (!token) {
      return NextResponse.json({ error: 'Sessão não informada.' }, { status: 401 });
    }

    const corpo = (await request.json()) as { chamadoId?: string };
    const chamadoId = corpo.chamadoId?.trim() || '';

    if (!/^[0-9a-f-]{36}$/i.test(chamadoId)) {
      return NextResponse.json({ error: 'Chamado inválido.' }, { status: 400 });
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
        id, numero_chamado, tipo, status, titulo, solicitante_email, responsavel_email,
        orcamento_numero, item_numero, conclusao,
        confirmacao_vendas_enviada_em,
        acoes:chamados_assistencia_acoes(id, descricao),
        clientes!inner(empresa, nome_fantasia, codigo_cliente)
      `)
      .eq('id', chamadoId)
      .single();

    if (erroChamado || !chamado) {
      return NextResponse.json(
        { error: 'Chamado não encontrado ou fora da sua alçada.' },
        { status: 404 }
      );
    }

    if (chamado.status !== 'concluido') {
      return NextResponse.json(
        { error: 'O chamado ainda não foi concluído.' },
        { status: 409 }
      );
    }

    if (chamado.confirmacao_vendas_enviada_em) {
      return NextResponse.json({ ok: true, duplicado: true });
    }

    const clienteRelacao = Array.isArray(chamado.clientes)
      ? chamado.clientes[0]
      : chamado.clientes;
    const cliente =
      clienteRelacao?.nome_fantasia || clienteRelacao?.empresa || 'Cliente';
    const tipo = obterTipoChamado(chamado.tipo as TipoChamadoAssistencia);
    const referencia = [
      chamado.orcamento_numero ? `Orçamento: ${chamado.orcamento_numero}` : '',
      chamado.item_numero ? `Item: ${chamado.item_numero}` : ''
    ]
      .filter(Boolean)
      .join('\n');

    const corpoEmail = [
      'Um chamado de Assistência Técnica / Engenharia foi concluído.',
      '',
      `Cliente: ${cliente}`,
      `Ocorrência: ${tipo.rotulo}`,
      `Chamado: ${chamado.numero_chamado}`,
      `Descrição: ${chamado.titulo}`,
      referencia,
      chamado.responsavel_email
        ? `Responsável: ${chamado.responsavel_email}`
        : '',
      '',
      'Conclusão:',
      formatarConclusao((chamado.conclusao || {}) as Record<string, unknown>, chamado.acoes ?? []),
      '',
      `Concluído por: ${user.email}`,
      '',
      'CRM Friese'
    ]
      .filter((linha, indice, linhas) => linha !== '' || linhas[indice - 1] !== '')
      .join('\n');

    await enviarEmailMicrosoft365({
      destinatarios: [chamado.solicitante_email],
      assunto: `${chamado.numero_chamado} concluído - ${cliente}`,
      corpo: corpoEmail,
      nomeRemetente: 'CRM Friese'
    });

    const enviadoEm = new Date().toISOString();
    const { error: erroAtualizacao } = await supabase
      .from('chamados_assistencia_tecnica')
      .update({ confirmacao_vendas_enviada_em: enviadoEm })
      .eq('id', chamadoId);

    if (erroAtualizacao) throw erroAtualizacao;

    return NextResponse.json({ ok: true, enviadoEm });
  } catch (error) {
    console.error('Erro ao confirmar conclusão do chamado técnico:', error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'Não foi possível enviar a confirmação.'
      },
      { status: 500 }
    );
  }
}
