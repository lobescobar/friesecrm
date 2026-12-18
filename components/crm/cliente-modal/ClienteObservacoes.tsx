'use client';

import ClienteOcorrencias from './ClienteOcorrencias';
import ClienteHistoricoOcorrencias from './ClienteHistoricoOcorrencias';

type ClienteObservacoesProps = {
  clienteId: string;
  isAdmin: boolean;
  usuarioId: string;
  usuarioEmail: string;
  lembreteTitulo: string;
  lembreteDescricao: string;
  lembreteEquipamento: string;
  lembreteCodigoMaquina: string;
  lembreteContatoNome: string;
  lembreteContatoTelefone: string;
  lembreteContatoEmail: string;
  lembreteEm: string;
  lembreteEnviadoEm?: string | null;
  onLembreteTituloChange: (valor: string) => void;
  onLembreteDescricaoChange: (valor: string) => void;
  onLembreteEquipamentoChange: (valor: string) => void;
  onLembreteCodigoMaquinaChange: (valor: string) => void;
  onLembreteContatoNomeChange: (valor: string) => void;
  onLembreteContatoTelefoneChange: (valor: string) => void;
  onLembreteContatoEmailChange: (valor: string) => void;
  onLembreteChange: (valor: string) => void;
  onAbrirChamado: (chamadoId: string) => void;
};

export default function ClienteObservacoes({
  clienteId,
  isAdmin,
  usuarioId,
  usuarioEmail,
  lembreteTitulo,
  lembreteDescricao,
  lembreteEquipamento,
  lembreteCodigoMaquina,
  lembreteContatoNome,
  lembreteContatoTelefone,
  lembreteContatoEmail,
  lembreteEm,
  lembreteEnviadoEm,
  onLembreteTituloChange,
  onLembreteDescricaoChange,
  onLembreteEquipamentoChange,
  onLembreteCodigoMaquinaChange,
  onLembreteContatoNomeChange,
  onLembreteContatoTelefoneChange,
  onLembreteContatoEmailChange,
  onLembreteChange,
  onAbrirChamado
}: ClienteObservacoesProps) {
  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 border-b border-slate-100 pb-3">
        <h4 className="text-sm font-bold uppercase tracking-widest text-slate-500">
          Observações / histórico
        </h4>
        <p className="mt-1 text-sm text-slate-500">
          Anotações sobre visitas, negociação, pedidos ou próximos passos.
        </p>
      </div>

      <ClienteOcorrencias
        clienteId={clienteId}
        onAbrirChamado={onAbrirChamado}
      />

      <ClienteHistoricoOcorrencias
        clienteId={clienteId}
        isAdmin={isAdmin}
        usuarioId={usuarioId}
        usuarioEmail={usuarioEmail}
      />

      <div className="mt-4 border-t border-slate-100 pt-4">
        <label className="mb-3 block" htmlFor="observacoes-lembrete-titulo">
          <span className="mb-1 block text-[10px] font-bold uppercase tracking-widest text-slate-400">
            Título do lembrete
          </span>
          <input
            id="observacoes-lembrete-titulo"
            type="text"
            maxLength={180}
            value={lembreteTitulo}
            onChange={(event) => onLembreteTituloChange(event.target.value)}
            placeholder="Assunto principal do lembrete"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </label>
        <div className="grid gap-3 lg:grid-cols-2">
          <label className="block" htmlFor="observacoes-lembrete-descricao">
            <span className="mb-1 block text-[10px] font-bold uppercase tracking-widest text-slate-400">
              Descrição do lembrete
            </span>
            <textarea
              id="observacoes-lembrete-descricao"
              rows={5}
              maxLength={1000}
              value={lembreteDescricao}
              onChange={(event) => onLembreteDescricaoChange(event.target.value)}
              placeholder="Descreva a ação ou informação que deverá ser lembrada"
              className="h-[130px] w-full resize-y rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </label>
          <div className="grid gap-3">
            <label className="block" htmlFor="observacoes-lembrete-equipamento">
              <span className="mb-1 block text-[10px] font-bold uppercase tracking-widest text-slate-400">
                Equipamento
              </span>
              <input
                id="observacoes-lembrete-equipamento"
                type="text"
                maxLength={250}
                value={lembreteEquipamento}
                onChange={(event) => onLembreteEquipamentoChange(event.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="block" htmlFor="observacoes-lembrete-codigo-maquina">
              <span className="mb-1 block text-[10px] font-bold uppercase tracking-widest text-slate-400">
                Cód. da máquina
              </span>
              <input
                id="observacoes-lembrete-codigo-maquina"
                type="text"
                maxLength={100}
                value={lembreteCodigoMaquina}
                onChange={(event) => onLembreteCodigoMaquinaChange(event.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
          </div>
        </div>

        <div className="mt-3">
          <span className="mb-1 block text-[10px] font-bold uppercase tracking-widest text-slate-400">
            Contato
          </span>
          <div className="grid gap-3 md:grid-cols-3">
            <label className="block" htmlFor="observacoes-lembrete-contato-nome">
              <span className="sr-only">Nome do contato</span>
              <input
                id="observacoes-lembrete-contato-nome"
                type="text"
                maxLength={250}
                value={lembreteContatoNome}
                onChange={(event) => onLembreteContatoNomeChange(event.target.value)}
                placeholder="Nome"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="block" htmlFor="observacoes-lembrete-contato-telefone">
              <span className="sr-only">Telefone do contato</span>
              <input
                id="observacoes-lembrete-contato-telefone"
                type="tel"
                maxLength={80}
                value={lembreteContatoTelefone}
                onChange={(event) => onLembreteContatoTelefoneChange(event.target.value)}
                placeholder="Telefone"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="block" htmlFor="observacoes-lembrete-contato-email">
              <span className="sr-only">E-mail do contato</span>
              <input
                id="observacoes-lembrete-contato-email"
                type="email"
                maxLength={254}
                value={lembreteContatoEmail}
                onChange={(event) => onLembreteContatoEmailChange(event.target.value)}
                placeholder="E-mail"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
          </div>
        </div>
        <label className="mt-3 block" htmlFor="observacoes-lembrete">
          <span className="mb-1 block text-[10px] font-bold uppercase tracking-widest text-slate-400">
            Lembrete (data e hora)
          </span>
          <input
            id="observacoes-lembrete"
            type="datetime-local"
            value={lembreteEm}
            onChange={(event) => onLembreteChange(event.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm sm:max-w-sm"
          />
        </label>
        <p className="mt-2 text-xs text-slate-500">
          O vendedor responsável pela carteira receberá a descrição por e-mail
          na data e hora informadas.
        </p>
        {lembreteEnviadoEm ? (
          <p className="mt-2 text-xs font-semibold text-green-700" role="status">
            Lembrete enviado.
          </p>
        ) : lembreteEm ? (
          <p className="mt-2 text-xs font-semibold text-amber-700" role="status">
            Lembrete programado.
          </p>
        ) : null}
      </div>
    </section>
  );
}
