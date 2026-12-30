export default function IconeOrdenacao({ direcao }: { direcao?: 'asc' | 'desc' }) {
  return (
    <span aria-hidden="true" className={`ml-1 text-[10px] ${direcao ? 'text-slate-900' : 'opacity-30'}`}>
      {direcao === 'asc' ? '▲' : direcao === 'desc' ? '▼' : '⇅'}
    </span>
  );
}
