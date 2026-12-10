import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { NextRequest, NextResponse } from 'next/server';
import {
  importarHistoricoOrcamentos,
  processarPlanilhaOrcamentos
} from '../../../../lib/importacaoOrcamentos';
import { buscarUltimoEmailComPlanilhaMicrosoft365 } from '../../../../lib/microsoftGraph';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

const ASSUNTO_ORCAMENTOS = 'ORÇAMENTOS AI';
const CAIXA_POSTAL_PADRAO = 'comercial@friese.com.br';

function criarSupabaseServico() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceRoleKey) {
    throw new Error('Configuração de serviço do Supabase ausente.');
  }

  return createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
}

function validarCron(request: NextRequest) {
  const segredos = [
    process.env.CRON_SECRET,
    process.env.REMINDER_DISPATCH_SECRET
  ]
    .map((segredo) => segredo?.trim())
    .filter((segredo): segredo is string => Boolean(segredo));
  const autorizacao = request.headers.get('authorization');

  if (segredos.length === 0) {
    return NextResponse.json(
      { error: 'Segredo do agendador não configurado.' },
      { status: 500 }
    );
  }

  if (!segredos.some((segredo) => autorizacao === `Bearer ${segredo}`)) {
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
  }

  return null;
}

async function reservarImportacao(
  supabase: SupabaseClient,
  dados: {
    messageId: string;
    internetMessageId: string | null;
    caixaPostal: string;
    assunto: string;
    recebidoEm: string;
    anexoNome: string;
  }
) {
  const { data: existente, error: erroConsulta } = await supabase
    .from('importacoes_automaticas_orcamentos')
    .select('id,status,updated_at')
    .eq('message_id', dados.messageId)
    .maybeSingle();

  if (erroConsulta) throw erroConsulta;

  if (existente?.status === 'concluido') {
    return { id: existente.id, ignorado: true };
  }

  if (existente?.status === 'processando') {
    const atualizadoEm = Date.parse(existente.updated_at || '');
    const reservaAtiva =
      Number.isFinite(atualizadoEm) &&
      Date.now() - atualizadoEm < 30 * 60 * 1000;

    if (reservaAtiva) {
      return { id: existente.id, ignorado: true };
    }
  }

  const valores = {
    internet_message_id: dados.internetMessageId,
    caixa_postal: dados.caixaPostal,
    assunto: dados.assunto,
    recebido_em: dados.recebidoEm,
    anexo_nome: dados.anexoNome,
    status: 'processando',
    resultado: null,
    erro: null,
    concluido_em: null,
    updated_at: new Date().toISOString()
  };

  if (existente) {
    const { error } = await supabase
      .from('importacoes_automaticas_orcamentos')
      .update(valores)
      .eq('id', existente.id);

    if (error) throw error;
    return { id: existente.id, ignorado: false };
  }

  const { data, error } = await supabase
    .from('importacoes_automaticas_orcamentos')
    .insert({
      message_id: dados.messageId,
      ...valores
    })
    .select('id')
    .single();

  if (error?.code === '23505') {
    return { id: '', ignorado: true };
  }
  if (error) throw error;

  return { id: data.id, ignorado: false };
}

export async function GET(request: NextRequest) {
  const erroAutorizacao = validarCron(request);
  if (erroAutorizacao) return erroAutorizacao;

  const caixaPostal =
    process.env.MICROSOFT_IMPORT_MAILBOX?.trim().toLowerCase() ||
    CAIXA_POSTAL_PADRAO;
  const supabase = criarSupabaseServico();
  let registroId = '';

  try {
    const email = await buscarUltimoEmailComPlanilhaMicrosoft365({
      caixaPostal,
      assunto: ASSUNTO_ORCAMENTOS
    });

    if (!email) {
      return NextResponse.json({
        ok: true,
        ignorado: true,
        motivo: 'email_nao_encontrado',
        caixaPostal,
        assunto: ASSUNTO_ORCAMENTOS
      });
    }

    const reserva = await reservarImportacao(supabase, {
      messageId: email.id,
      internetMessageId: email.internetMessageId,
      caixaPostal,
      assunto: email.assunto,
      recebidoEm: email.recebidoEm,
      anexoNome: email.anexo.nome
    });
    registroId = reserva.id;

    if (reserva.ignorado) {
      return NextResponse.json({
        ok: true,
        ignorado: true,
        motivo: 'email_ja_processado_ou_em_processamento',
        emailRecebidoEm: email.recebidoEm,
        anexo: email.anexo.nome
      });
    }

    const arquivo = new File(
      [new Uint8Array(email.anexo.conteudo)],
      email.anexo.nome,
      { type: email.anexo.contentType }
    );
    const processamento = await processarPlanilhaOrcamentos(arquivo, supabase);

    if (processamento.registros.length === 0) {
      throw new Error(
        'A planilha do e-mail foi lida, mas não possui orçamentos válidos para importar.'
      );
    }

    const resultado = await importarHistoricoOrcamentos(
      {
        registros: processamento.registros,
        arquivoNome: email.anexo.nome,
        resumo: processamento.resumo
      },
      supabase
    );
    const concluidoEm = new Date().toISOString();
    const { error: erroAtualizacao } = await supabase
      .from('importacoes_automaticas_orcamentos')
      .update({
        status: 'concluido',
        resultado: {
          ...resultado,
          resumo: processamento.resumo
        },
        erro: null,
        concluido_em: concluidoEm,
        updated_at: concluidoEm
      })
      .eq('id', registroId);

    if (erroAtualizacao) throw erroAtualizacao;

    return NextResponse.json({
      ok: true,
      ignorado: false,
      caixaPostal,
      assunto: email.assunto,
      emailRecebidoEm: email.recebidoEm,
      anexo: email.anexo.nome,
      resultado
    });
  } catch (erro) {
    const mensagem =
      erro instanceof Error
        ? erro.message
        : 'Erro inesperado na atualização automática.';

    if (registroId) {
      await supabase
        .from('importacoes_automaticas_orcamentos')
        .update({
          status: 'erro',
          erro: mensagem.slice(0, 4000),
          updated_at: new Date().toISOString()
        })
        .eq('id', registroId);
    }

    console.error('Erro na atualização automática de orçamentos:', erro);
    return NextResponse.json({ error: mensagem }, { status: 500 });
  }
}
