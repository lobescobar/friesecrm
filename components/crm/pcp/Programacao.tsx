'use client';

import IconeOrdenacao from '../IconeOrdenacao';
import { useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../../../lib/supabase';

// dados!C,D,H,B,G,E,J,K,L,M,N,P:AM — manter a ordem do instantâneo.
const colunas = [
  'OP','It','Tipo','Cliente','QT','Descrição','Furo','Esp','Furos','Al.','Tam',
  'Prazos','Reprog','uni.','T.liq','Liberado','Vend.','Emissão','cod. Pagto',
  'Municipio','mês','Seq','Semana','entrega','Dt. CSP','T.bruto','Status',
  'data Fat.','saída','Cod. Pagto.','atraso','Lote','Prev','MP','SEM'
].map((nome, i) => ({ nome, i })).filter(({ nome }) =>
  !['Reprog', 'Vend.', 'cod. Pagto', 'Municipio', 'Cod. Pagto.', 'atraso', 'SEM'].includes(nome)
);
type Registro = { linha: number; valores: (string | number | null)[] };
const numero = new Intl.NumberFormat('pt-BR', {minimumFractionDigits: 2, maximumFractionDigits: 2});
const porPagina = 100;
const texto = new Intl.Collator('pt-BR', { numeric: true });
function normalizar(s: string) {
  return s.trim().toLowerCase().replace(/^0+(?=\d+$)/, '');
}
function comparar(a: string, b: string, sentido = 1) {
  if (!a || !b) return Number(!a) - Number(!b);
  const chave = (s: string) => {
    if (/^\d{2}\/\d{2}\/\d{4}$|^\d{2}\/\d{4}$/.test(s)) return s.split('/').reverse().join('');
    return s.replace(/^R\$\s*/, '').replace(/\./g, '').replace(',', '.');
  };
  const x = Number(chave(a)), y = Number(chave(b));
  return sentido * (Number.isFinite(x) && Number.isFinite(y) ? x-y : texto.compare(a,b));
}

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

export default function Programacao({ opInicial = '' }: { opInicial?: string }) {
  const [dados, setDados] = useState<Registro[] | null>(null);
  const [erro, setErro] = useState(false);
  const [busca, setBusca] = useState(normalizar(opInicial));
  const [filtros, setFiltros] = useState<Record<number,string[]>>({});
  const [ordem, setOrdem] = useState<{i:number; sentido:number} | null>(null);
  const [menu, setMenu] = useState({i:0, nome:'', valores:[] as string[]});
  const [pesquisa, setPesquisa] = useState('');
  const [manual, setManual] = useState(false);
  const [marcados, setMarcados] = useState(new Set<string>());
  const dialogo = useRef<HTMLDialogElement>(null);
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
  const termo = normalizar(busca);
  const base = useMemo(() => linhas.filter(({campos}) =>
    termo && opInicial && termo === normalizar(opInicial)
      ? normalizar(campos[0]) === termo
      : !termo || colunas.some(({ i }) => campos[i].toLowerCase().includes(termo))), [linhas,termo,opInicial]);
  const itens = useMemo(() => {
    const ativos = Object.entries(filtros).map(([k,v]) => ({i:Number(k), valores:new Set(v)}));
    const lista = base.filter(r => ativos.every(f => f.valores.has(r.campos[f.i])));
    if (ordem) lista.sort((a,b) => comparar(a.campos[ordem.i],b.campos[ordem.i],ordem.sentido));
    return lista;
  }, [base,filtros,ordem]);
  const status = filtros[26]?.length === 1 ? filtros[26][0] || '-' : filtros[26] ? '*' : '';
  const visiveis = menu.valores.filter(v => (v || '(Em branco)').toLowerCase().includes(normalizar(pesquisa)));
  const todos = visiveis.length > 0 && visiveis.every(v => marcados.has(v));
  const selecionados = [...marcados];
  function aplicar(i:number, valores?:string[]) {
    const novos = {...filtros};
    if (valores) novos[i] = valores;
    else delete novos[i];
    setFiltros(novos);
    irPara(0);
    dialogo.current?.close();
  }
  function abrir(i:number, nome:string, botao:HTMLButtonElement) {
    const valores = [...new Set(linhas.map(r => r.campos[i]))].sort((a,b) => comparar(a,b));
    setMenu({i,nome,valores});
    setPesquisa('');
    setManual(!!filtros[i]);
    setMarcados(new Set(filtros[i] ?? valores));
    const d = dialogo.current!;
    const pos = botao.getBoundingClientRect();
    d.style.left = Math.max(8,Math.min(pos.left,window.innerWidth-352))+'px';
    d.style.top = Math.max(8,Math.min(pos.bottom+4,window.innerHeight-456))+'px';
    d.showModal();
  }
  function ordenar(i:number,sentido:number) {
    setOrdem(sentido ? {i,sentido} : null);
    irPara(0);
    dialogo.current?.close();
  }
  const inicio = pagina * porPagina;
  function irPara(n: number) {
    setPagina(n);
    if (grade.current) grade.current.scrollTop = 0;
  }
  const controle = 'rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm disabled:opacity-40';
  const fixa = (i: number) => i === 0 ? 'sticky left-0 w-14 min-w-14 max-w-14' :
    i === 1 ? 'sticky left-14 border-r border-slate-200' : '';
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
          onChange={e => aplicar(26,e.target.value ? [e.target.value === '-' ? '' : e.target.value] : undefined)}>
          <option value="">Todos os status</option>
          {status === '*' && <option disabled value="*">Vários status</option>}
          <option value="-">Sem status</option>
          {opcoes.map(s => <option key={s}>{s}</option>)}
        </select>
        <button className={controle} disabled={!busca && !ordem && !Object.keys(filtros).length}
          onClick={() => {setBusca(''); setFiltros({}); ordenar(0,0);}}>Limpar filtros e ordem</button>
      </div>
      <dialog ref={dialogo} aria-label={'Filtrar ' + menu.nome}
        onClick={e => {if (e.target === e.currentTarget) dialogo.current?.close();}}
        className="fixed m-0 max-h-[95dvh] w-[336px] max-w-[95vw] rounded-2xl bg-white p-0 text-sm text-slate-800 shadow-xl backdrop:bg-slate-900/10">
        <div className="space-y-2 p-4">
          <strong>{menu.nome}</strong>
          <div className="flex gap-2">
            <button className={controle} onClick={() => ordenar(menu.i,1)}>↑ Crescente</button>
            <button className={controle} onClick={() => ordenar(menu.i,-1)}>↓ Decrescente</button>
          </div>
          <input className={controle+' w-full'} type="search" placeholder="Pesquisar valores" aria-label="Pesquisar valores"
            value={pesquisa} onChange={e => {
              const termoLista = normalizar(e.target.value);
              setPesquisa(e.target.value);
              if (!manual) setMarcados(new Set(menu.valores.filter(v =>
                (v || '(Em branco)').toLowerCase().includes(termoLista))));
            }} />
          <label className="flex items-center gap-2 font-bold">
            <input type="checkbox" checked={todos} disabled={!visiveis.length}
              ref={el => {if (el) el.indeterminate = !todos && visiveis.some(v => marcados.has(v));}}
              onChange={() => {
                const prox = new Set(marcados);
                for (const v of visiveis) {
                  if (todos) prox.delete(v); else prox.add(v);
                }
                setManual(true);
                setMarcados(prox);
              }}/>Selecionar tudo
            <span className="ml-auto text-xs font-normal">{marcados.size} selecionados</span>
          </label>
          <div className="h-44 overflow-auto rounded-lg border border-slate-200 p-1">
            {!visiveis.length && 'Nenhum valor encontrado.'}
            {visiveis.map(v => <label key={v} className="flex cursor-pointer items-center gap-2 break-all px-2 py-1 hover:bg-slate-100">
              <input type="checkbox" checked={marcados.has(v)} onChange={() => {
                const prox = new Set(marcados);
                if (prox.has(v)) prox.delete(v); else prox.add(v);
                setManual(true);
                setMarcados(prox);
              }}/>{v || '(Em branco)'}
            </label>)}
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button className="mr-auto text-xs underline" onClick={() => aplicar(menu.i)}>Limpar filtro</button>
            <button className={controle} onClick={() => dialogo.current?.close()}>Cancelar</button>
            <button className="rounded-xl bg-slate-950 px-4 py-2 font-bold text-white disabled:opacity-40" disabled={!selecionados.length}
              onClick={() => aplicar(menu.i,selecionados.length === menu.valores.length ? undefined : selecionados)}>OK</button>
          </div>
        </div>
      </dialog>
      {erro ? <p role="alert">Não foi possível carregar a programação. Atualize a página.</p> :
        !dados ? <p>Carregando programação…</p> : (
        <>
          <div ref={grade} className="max-h-[62vh] overflow-auto rounded-xl border border-slate-200">
            <table aria-label="Programação de produção" className="w-max border-separate border-spacing-0 text-left text-[12px] leading-4 tabular-nums">
              <thead className="sticky top-0 z-10 bg-slate-50">
                <tr>{colunas.map(({nome,i}) => <th scope="col" key={nome}
                  aria-sort={ordem?.i === i ? ordem.sentido === 1 ? 'ascending' : 'descending' : 'none'}
                  className={fixa(i) + ' whitespace-nowrap border-b border-slate-200 bg-slate-50 text-left font-semibold text-slate-900 hover:bg-slate-100'}>
                  <div className="flex items-center">
                    <button type="button" title={'Ordenar por '+nome}
                      className={'cursor-pointer py-2 pl-1.5 text-left ' + (filtros[i] ? 'underline decoration-amber-600 decoration-2 underline-offset-4' : '')}
                      onClick={() => ordenar(i,ordem?.i !== i ? 1 : ordem.sentido === 1 ? -1 : 0)}>
                      {nome}
                    </button>
                    <button type="button" aria-label={'Filtrar '+nome} title={'Filtrar '+nome}
                      aria-haspopup="dialog" aria-pressed={!!filtros[i]}
                      className="group/filtro inline-grid h-8 w-6 shrink-0 cursor-pointer place-items-center hover:text-blue-700"
                      onClick={e => abrir(i,nome,e.currentTarget)}>
                      <span className="inline-grid size-[14.4px] place-items-center rounded-sm border border-slate-300 bg-white leading-none group-hover/filtro:border-slate-500 [&>span]:ml-0">
                        <IconeOrdenacao direcao={ordem?.i === i ? (ordem.sentido === 1 ? 'asc' : 'desc') : undefined} />
                      </span>
                    </button>
                  </div>
                </th>)}</tr>
              </thead>
              <tbody>{itens.slice(inicio,inicio+porPagina).map(r => (
                <tr key={r.linha} className="group odd:bg-white even:bg-slate-50">
                  {colunas.map(({nome,i}) => <td key={nome}
                    className={fixa(i) + ' border-b border-slate-100 bg-inherit px-1.5 py-1 text-left group-hover:bg-amber-50 ' +
                      (i === 5 ? 'max-w-[280px] whitespace-pre-wrap break-words' :
                        i === 3 ? 'max-w-[170px] whitespace-pre-wrap break-words' : 'whitespace-pre')}>{r.campos[i]}</td>)}
                </tr>
              ))}</tbody>
            </table>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="mr-auto text-sm text-slate-600" aria-live="polite">
              {itens.length ? `${inicio+1}–${Math.min(inicio+porPagina,itens.length)} de ${itens.length.toLocaleString('pt-BR')} itens` : 'Nenhum item encontrado.'}
            </span>
            <button className={controle} disabled={!pagina} onClick={() => irPara(pagina-1)}>Anterior</button>
            <button className={controle} disabled={inicio+porPagina >= itens.length} onClick={() => irPara(pagina+1)}>Próxima</button>
          </div>
        </>
      )}
    </section>
  );
}
