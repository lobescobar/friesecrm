import { createClient } from '@supabase/supabase-js';
import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';

function criarClienteSupabase(chave: string, token?: string) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;

  if (!url) {
    throw new Error('Configuração do Supabase ausente no servidor.');
  }

  return createClient(url, chave, {
    global: token
      ? { headers: { Authorization: `Bearer ${token}` } }
      : undefined,
    auth: { persistSession: false, autoRefreshToken: false }
  });
}

export async function GET(request: NextRequest) {
  try {
    const autorizacao = request.headers.get('authorization');
    const token = autorizacao?.startsWith('Bearer ')
      ? autorizacao.slice(7)
      : '';
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!token) {
      return NextResponse.json(
        { error: 'Sessão não informada.' },
        { status: 401 }
      );
    }

    if (!anonKey || !serviceRoleKey) {
      throw new Error('Configuração do Supabase incompleta no servidor.');
    }

    const supabaseAutenticado = criarClienteSupabase(anonKey, token);
    const {
      data: { user },
      error: erroUsuario
    } = await supabaseAutenticado.auth.getUser();

    if (erroUsuario || !user?.id) {
      return NextResponse.json(
        { error: 'Sessão inválida ou expirada.' },
        { status: 401 }
      );
    }

    const supabaseAdmin = criarClienteSupabase(serviceRoleKey);
    const { data, error } = await supabaseAdmin
      .from('profiles')
      .select('email')
      .not('email', 'is', null)
      .order('email', { ascending: true });

    if (error) {
      throw error;
    }

    const emails = Array.from(
      new Set(
        (data || [])
          .map((perfil) => String(perfil.email || '').trim().toLowerCase())
          .filter((email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      )
    );

    return NextResponse.json(
      { emails },
      { headers: { 'Cache-Control': 'private, max-age=300' } }
    );
  } catch (error) {
    console.error('Erro ao carregar responsáveis do CRM:', error);
    return NextResponse.json(
      { error: 'Não foi possível carregar os responsáveis.' },
      { status: 500 }
    );
  }
}
