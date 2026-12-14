'use client';

export type ClienteModalSecao =
  | 'dados'
  | 'contatos'
  | 'historico'
  | 'chamado-equipamentos'
  | 'observacoes';

type ClienteModalNavProps = {
  secaoAtiva: ClienteModalSecao;
  onChange: (secao: ClienteModalSecao) => void;
};

const secoes: Array<{
  id: ClienteModalSecao;
  label: string;
}> = [
  {
    id: 'dados',
    label: 'Dados'
  },
  {
    id: 'contatos',
    label: 'Contatos'
  },
  {
    id: 'historico',
    label: 'Histórico'
  },
  {
    id: 'chamado-equipamentos',
    label: 'Equipamentos'
  },
  {
    id: 'observacoes',
    label: 'Observações'
  }
];

export default function ClienteModalNav({
  secaoAtiva,
  onChange
}: ClienteModalNavProps) {
  return (
    <nav
      aria-label="Seções do cliente"
      className="overflow-x-auto rounded-3xl border border-slate-200 bg-white p-2 shadow-sm lg:overflow-visible"
    >
      <div className="flex min-w-max gap-2 lg:min-w-0 lg:flex-col">
        {secoes.map((secao) => {
          const ativo = secaoAtiva === secao.id;

          return (
            <button
              key={secao.id}
              type="button"
              onClick={() => onChange(secao.id)}
              className={`flex min-h-[58px] items-center justify-center rounded-2xl border px-4 py-3 text-center transition ${
                ativo
                  ? 'border-slate-900 bg-slate-900 text-white shadow-sm'
                  : 'border-transparent bg-white text-slate-600 hover:border-slate-200 hover:bg-slate-50'
              }`}
            >
              <span className="text-sm font-bold">{secao.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
