type Props = {
  pedido: string | null;
  onAbrir?: (pedido: string) => void;
};

export default function PedidoOP({ pedido, onAbrir }: Props) {
  const numero = pedido?.trim();
  if (!numero || !onAbrir || !/^[0-9]+$/.test(numero)) return numero || '-';

  return (
    <button
      type="button"
      className="font-bold text-blue-700 underline-offset-4 hover:underline"
      aria-label={`Abrir pedido ${numero} na Programação do PCP`}
      onClick={() => onAbrir(numero)}
    >
      {numero}
    </button>
  );
}
