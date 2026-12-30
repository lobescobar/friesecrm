'use client';

import type { AreaCRM, AreaNavegacaoCRM } from '../../../types/crmNavegacao';
import type { Profile } from '../../../types';

const areasCRM: AreaNavegacaoCRM[] = [
  {
    id: 'funil',
    titulo: 'Funil comercial'
  },
  {
    id: 'orcamentos',
    titulo: 'Orçamentos'
  },
  {
    id: 'clientes',
    titulo: 'Clientes'
  },
  {
    id: 'mapa',
    titulo: 'Mapa'
  },
  {
    id: 'assistencia',
    titulo: 'Ass. Técnica'
  },
  {
    id: 'pcp',
    titulo: 'PCP',
    adminOnly: true
  },
  {
    id: 'administracao',
    titulo: 'Administração',
    adminOnly: true
  },
  {
    id: 'auditoria',
    titulo: 'Auditoria',
    adminOnly: true
  }
];

type NavegacaoAreasCRMProps = {
  areaAtiva: AreaCRM;
  isAdmin: boolean;
  perfil: Profile['role'];
  onChange: (area: AreaCRM) => void;
};

export default function NavegacaoAreasCRM({
  areaAtiva,
  isAdmin,
  perfil,
  onChange
}: NavegacaoAreasCRMProps) {
  const areasVisiveis = areasCRM.filter(
    (area) =>
      (!area.adminOnly || isAdmin) &&
      !(perfil === 'tecnica' && area.id === 'funil')
  );

  return (
    <nav
      aria-label="Áreas do CRM"
      className="crm-card mb-4 rounded-3xl p-2 xl:flex xl:h-[74px] xl:items-center"
    >
      <div className="grid w-full gap-2 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-8">
        {areasVisiveis.map((area) => {
          const ativa = areaAtiva === area.id;

          return (
            <button
              key={area.id}
              type="button"
              onClick={() => onChange(area.id)}
              aria-current={ativa ? 'page' : undefined}
              className={`flex h-[58px] items-center justify-center rounded-2xl border px-4 py-2 text-center transition focus-visible:outline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-amber-400 ${
                ativa
                  ? 'border-[#c58a2a] bg-[#fff7e8] text-slate-950 shadow-sm'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
              }`}
            >
              <span className="text-sm font-extrabold leading-tight">
                {area.titulo}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
