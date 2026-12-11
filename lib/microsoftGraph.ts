type DestinatarioGraph = {
  emailAddress: {
    address: string;
  };
};

type MensagemGraph = {
  id: string;
  internetMessageId?: string | null;
  subject?: string | null;
  receivedDateTime?: string | null;
  hasAttachments?: boolean;
};

type AnexoGraph = {
  id: string;
  name?: string | null;
  contentType?: string | null;
  size?: number;
  isInline?: boolean;
};

export type EmailPlanilhaMicrosoft365 = {
  id: string;
  internetMessageId: string | null;
  assunto: string;
  recebidoEm: string;
  anexo: {
    id: string;
    nome: string;
    contentType: string;
    tamanho: number;
    conteudo: ArrayBuffer;
  };
};

function lerVariavelObrigatoria(nome: string) {
  const valor = process.env[nome]?.trim();

  if (!valor) {
    throw new Error(`Variável de ambiente obrigatória ausente: ${nome}.`);
  }

  return valor;
}

async function obterTokenMicrosoftGraph() {
  const tenantId = lerVariavelObrigatoria('MICROSOFT_TENANT_ID');
  const clientId = lerVariavelObrigatoria('MICROSOFT_CLIENT_ID');
  const clientSecret = lerVariavelObrigatoria('MICROSOFT_CLIENT_SECRET');

  const corpo = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    scope: 'https://graph.microsoft.com/.default',
    grant_type: 'client_credentials'
  });

  const resposta = await fetch(
    `https://login.microsoftonline.com/${encodeURIComponent(
      tenantId
    )}/oauth2/v2.0/token`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body: corpo,
      cache: 'no-store'
    }
  );

  const dados = (await resposta.json()) as {
    access_token?: string;
    error_description?: string;
  };

  if (!resposta.ok || !dados.access_token) {
    throw new Error(
      dados.error_description ||
        'Não foi possível autenticar o aplicativo no Microsoft 365.'
    );
  }

  return dados.access_token;
}

function normalizarAssunto(valor?: string | null) {
  return String(valor ?? '').trim().toLocaleUpperCase('pt-BR');
}

async function erroMicrosoftGraph(resposta: Response, operacao: string) {
  const detalhe = await resposta.text();
  const orientacao =
    resposta.status === 403
      ? ' Confirme se o aplicativo possui a permissão de aplicativo Mail.Read com consentimento do administrador.'
      : '';

  return new Error(
    `Microsoft Graph recusou ${operacao} (${resposta.status}). ${detalhe}${orientacao}`.trim()
  );
}

export async function buscarUltimoEmailComPlanilhaMicrosoft365(params: {
  caixaPostal: string;
  assunto: string;
  extensoesPermitidas?: string[];
}) {
  const caixaPostal = params.caixaPostal.trim().toLowerCase();
  const assunto = params.assunto.trim();
  const extensoesPermitidas = (
    params.extensoesPermitidas || ['xlsx', 'xls', 'xml']
  )
    .map((extensao) => extensao.trim().toLowerCase().replace(/^\./, ''))
    .filter((extensao) => /^[a-z0-9]+$/.test(extensao));

  if (!caixaPostal || !assunto || extensoesPermitidas.length === 0) {
    throw new Error('Caixa postal e assunto são obrigatórios para buscar a planilha.');
  }

  const padraoExtensao = new RegExp(
    `\\.(${extensoesPermitidas.join('|')})$`,
    'i'
  );

  const token = await obterTokenMicrosoftGraph();
  const query = new URLSearchParams({
    $search: `"subject:${assunto.replace(/"/g, '\\"')}"`,
    $select: 'id,internetMessageId,subject,receivedDateTime,hasAttachments',
    $top: '50'
  });
  const respostaMensagens = await fetch(
    `https://graph.microsoft.com/v1.0/users/${encodeURIComponent(
      caixaPostal
    )}/mailFolders/inbox/messages?${query.toString()}`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        ConsistencyLevel: 'eventual'
      },
      cache: 'no-store'
    }
  );

  if (!respostaMensagens.ok) {
    throw await erroMicrosoftGraph(respostaMensagens, 'a leitura da caixa postal');
  }

  const dadosMensagens = (await respostaMensagens.json()) as {
    value?: MensagemGraph[];
  };
  const mensagem = (dadosMensagens.value || [])
    .filter(
      (item) =>
        item.id &&
        item.hasAttachments &&
        item.receivedDateTime &&
        normalizarAssunto(item.subject) === normalizarAssunto(assunto)
    )
    .sort(
      (primeiro, segundo) =>
        Date.parse(segundo.receivedDateTime || '') -
        Date.parse(primeiro.receivedDateTime || '')
    )[0];

  if (!mensagem?.id || !mensagem.receivedDateTime) {
    return null;
  }

  const respostaAnexos = await fetch(
    `https://graph.microsoft.com/v1.0/users/${encodeURIComponent(
      caixaPostal
    )}/messages/${encodeURIComponent(mensagem.id)}/attachments?$select=id,name,contentType,size,isInline`,
    {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store'
    }
  );

  if (!respostaAnexos.ok) {
    throw await erroMicrosoftGraph(respostaAnexos, 'a listagem dos anexos');
  }

  const dadosAnexos = (await respostaAnexos.json()) as {
    value?: AnexoGraph[];
  };
  const anexo = (dadosAnexos.value || [])
    .filter(
      (item) =>
        item.id &&
        !item.isInline &&
        padraoExtensao.test(String(item.name || ''))
    )
    .sort((primeiro, segundo) => (segundo.size || 0) - (primeiro.size || 0))[0];

  if (!anexo?.id || !anexo.name) {
    throw new Error(
      `O e-mail mais recente com assunto ${assunto} não possui anexo ${extensoesPermitidas
        .map((extensao) => `.${extensao}`)
        .join(', ')}.`
    );
  }

  const respostaConteudo = await fetch(
    `https://graph.microsoft.com/v1.0/users/${encodeURIComponent(
      caixaPostal
    )}/messages/${encodeURIComponent(mensagem.id)}/attachments/${encodeURIComponent(
      anexo.id
    )}/$value`,
    {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store'
    }
  );

  if (!respostaConteudo.ok) {
    throw await erroMicrosoftGraph(respostaConteudo, 'o download do anexo');
  }

  return {
    id: mensagem.id,
    internetMessageId: mensagem.internetMessageId || null,
    assunto: mensagem.subject?.trim() || assunto,
    recebidoEm: mensagem.receivedDateTime,
    anexo: {
      id: anexo.id,
      nome: anexo.name,
      contentType: anexo.contentType || 'application/octet-stream',
      tamanho: anexo.size || 0,
      conteudo: await respostaConteudo.arrayBuffer()
    }
  } satisfies EmailPlanilhaMicrosoft365;
}

export async function enviarEmailMicrosoft365(params: {
  destinatarios: string[];
  assunto: string;
  corpo: string;
  remetente?: string;
  nomeRemetente?: string;
}) {
  const remetente =
    params.remetente?.trim() ||
    lerVariavelObrigatoria('MICROSOFT_MAIL_SENDER');
  const nomeRemetente = params.nomeRemetente?.trim();
  const token = await obterTokenMicrosoftGraph();

  const destinatarios = Array.from(
    new Set(
      params.destinatarios
        .map((email) => email.trim().toLowerCase())
        .filter(Boolean)
    )
  );

  if (destinatarios.length === 0) {
    throw new Error('Nenhum destinatário válido foi informado.');
  }

  const toRecipients: DestinatarioGraph[] = destinatarios.map((address) => ({
    emailAddress: { address }
  }));

  const resposta = await fetch(
    `https://graph.microsoft.com/v1.0/users/${encodeURIComponent(
      remetente
    )}/sendMail`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        message: {
          subject: params.assunto,
          ...(nomeRemetente
            ? {
                from: {
                  emailAddress: {
                    address: remetente,
                    name: nomeRemetente
                  }
                }
              }
            : {}),
          body: {
            contentType: 'Text',
            content: params.corpo
          },
          toRecipients
        },
        saveToSentItems: true
      }),
      cache: 'no-store'
    }
  );

  if (!resposta.ok) {
    const detalhe = await resposta.text();
    throw new Error(
      `Microsoft Graph recusou o envio (${resposta.status}). ${detalhe}`.trim()
    );
  }

  return {
    remetente,
    destinatarios
  };
}
