'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../../../lib/supabase';

// dados!C,D,H,B,G,E,J,K,L,M,N,P:AM — manter a ordem do instantâneo.
const colunas = [
  'OP','It','Tipo','Cliente','QT','Descrição','Furo','Esp','Furos','Al.','Tam',
  'Prazos','Reprog','uni.','T.liq','Liberado','Vend.','Emissão','cod. Pagto',
  'Municipio','mês','Seq','Semana','entrega','Dt. CSP','T.bruto','Status',
  'data Fat.','saída','Cod. Pagto.','atraso','Lote','Prev','MP','SEM'
].map((nome, i) => ({ nome, i })).filter(({ nome }) =>
  !['Vend.', 'cod. Pagto', 'Municipio', 'Cod. Pagto.'].includes(nome)
);
type Registro = { linha: number; valores: (string | number | null)[] };
const numero = new Intl.NumberFormat('pt-BR', {minimumFractionDigits: 2, maximumFractionDigits: 2});
const porPagina = 100;

function exibir(valor: Registro['valores'][number], i: number) {
  if (valor == null) return '';
  if (typeof valor === 'number' && [13,14,25].includes(i)) {
    return (i === 25 ? 'R$ ' : '') + numero.format(valor);
  }
  if (typeof valor === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(valor)) {
    const [ano, mes, dia] = valor.split('-');
    return i === 20 ? mes + '/' + ano : [dia, mes, ano].join('/');
  }
  return typeof valor === 'number' ? String(valor).replace('.', ',') : valor;
}

export default function Programacao() {
  const [dados, setDados] = useState<Registro[] | null>(null);
  const [erro, setErro] = useState(false);
  const [busca, setBusca] = useState('');
  const [status, setStatus] = useState('');
  const [pagina, setPagina] = useState(0);
  const grade = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let ativo = true;
    async function carregar() {
      const linhas: Registro[] = [];
      while (ativo) {
        const { data, error } = await supabase.from('pcp_programacao')
          .select('linha,valores').order('linha').range(linhas.length, linhas.length + 499);
        if (error) throw error;
        linhas.push(...data);
        if (data.length < 500) break;
      }
      if (ativo) setDados(linhas);
    }
    carregar().catch(() => { if (ativo) setErro(true); });
    return () => { ativo = false; };
  }, []);

  const linhas = useMemo(() => (dados ?? []).map(r => ({
    linha: r.linha, campos: r.valores.map(exibir)
  })), [dados]);
  const opcoes = [...new Set(linhas.map(r => r.campos[26]).filter(Boolean))].sort();
  const termo = busca.trim().toLowerCase().replace(/^0+(?=\d+$)/, '');
  const itens = linhas.filter(({campos}) =>
    (!status || (status === '-' ? !campos[26] : campos[26] === status)) &&
    (!termo || colunas.some(({ i }) => campos[i].toLowerCase().includes(termo))));
  const inicio = pagina * porPagina;
  function irPara(n: number) {
    setPagina(n);
    if (grade.current) grade.current.scrollTop = 0;
  }
  const controle = 'rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm disabled:opacity-40';
  const fixa = (i: number) => i === 0 ? 'sticky left-0 w-20 min-w-20 max-w-20' :
    i === 1 ? 'sticky left-20 border-r border-slate-200' : '';
  return (
    <section className="crm-card min-w-0 max-w-full overflow-hidden rounded-3xl p-4 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="mr-auto">
          <h2 className="text-xl font-extrabold text-slate-950">Programação</h2>
          <p className="text-xs text-slate-500">PCP · Programação AI (2026) · Somente leitura</p>
        </div>
        <input type="search" className={controle + ' min-w-0 flex-auto sm:max-w-xs'} aria-label="Buscar na programação"
          placeholder="Buscar OP, cliente, descrição ou MP" value={busca}
          onChange={e => {setBusca(e.target.value); irPara(0);}} />
        <select className={controle} aria-label="Filtrar status" value={status}
          onChange={e => {setStatus(e.target.value); irPara(0);}}>
          <option value="">Todos os status</option>
          <option value="-">Sem status</option>
          {opcoes.map(s => <option key={s}>{s}</option>)}
        </select>
      </div>
      {erro ? <p role="alert">Não foi possível carregar a programação. Atualize a página.</p> :
        !dados ? <p>Carregando programação…</p> : !itens.length ? <p>Nenhum item encontrado.</p> : (
        <>
          <div ref={grade} className="max-h-[62vh] overflow-auto rounded-xl border border-slate-200">
            <table aria-label="Programação de produção" className="w-max border-separate border-spacing-0 text-left text-sm tabular-nums">
              <thead className="sticky top-0 z-10 bg-slate-100">
                <tr>{colunas.map(({nome,i}) => <th scope="col" key={nome}
                  className={fixa(i) + ' whitespace-nowrap border-b border-slate-300 bg-slate-100 px-3 py-3 text-slate-700'}>{nome}</th>)}</tr>
              </thead>
              <tbody>{itens.slice(inicio,inicio+porPagina).map(r => (
                <tr key={r.linha} className="group odd:bg-white even:bg-slate-50">
                  {colunas.map(({nome,i}) => <td key={nome}
                    className={fixa(i) + ' border-b border-slate-100 bg-inherit px-3 py-2 group-hover:bg-amber-50 ' +
                      (i === 5 || i === 3 ? 'max-w-96 whitespace-pre-wrap break-words' : 'whitespace-pre') +
                      ([4,13,14,25,30].includes(i) ? ' text-right' : '')}>{r.campos[i]}</td>)}
                </tr>
              ))}</tbody>
            </table>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="mr-auto text-sm text-slate-600" aria-live="polite">
              {inicio+1}–{Math.min(inicio+porPagina,itens.length)} de {itens.length.toLocaleString('pt-BR')} itens
            </span>
            <button className={controle} disabled={!pagina} onClick={() => irPara(pagina-1)}>Anterior</button>
            <button className={controle} disabled={inicio+porPagina >= itens.length} onClick={() => irPara(pagina+1)}>Próxima</button>
          </div>
        </>
      )}
    </section>
  );
}
