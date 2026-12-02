const FUSO_HORARIO = 'America/Sao_Paulo';

type SituacaoDiaUtil = {
  data: string;
  diaUtil: boolean;
  motivo: 'dia_util' | 'fim_de_semana' | 'feriado';
  descricao: string | null;
};

function chaveData(ano: number, mes: number, dia: number) {
  return `${ano}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}

function chaveDataUtc(data: Date) {
  return chaveData(
    data.getUTCFullYear(),
    data.getUTCMonth() + 1,
    data.getUTCDate()
  );
}

function adicionarDiasUtc(data: Date, dias: number) {
  const resultado = new Date(data);
  resultado.setUTCDate(resultado.getUTCDate() + dias);
  return resultado;
}

// Algoritmo de Meeus/Jones/Butcher para calcular a Pascoa gregoriana.
function calcularPascoa(ano: number) {
  const a = ano % 19;
  const b = Math.floor(ano / 100);
  const c = ano % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;

  return new Date(Date.UTC(ano, mes - 1, dia));
}

function feriadosComerciais(ano: number) {
  const pascoa = calcularPascoa(ano);
  const feriados = new Map<string, string>([
    [chaveData(ano, 1, 1), 'Confraternizacao Universal'],
    [chaveData(ano, 4, 21), 'Tiradentes'],
    [chaveData(ano, 5, 1), 'Dia Mundial do Trabalho'],
    [chaveData(ano, 9, 7), 'Independencia do Brasil'],
    [chaveData(ano, 10, 12), 'Nossa Senhora Aparecida'],
    [chaveData(ano, 11, 2), 'Finados'],
    [chaveData(ano, 11, 15), 'Proclamacao da Republica'],
    [chaveData(ano, 11, 20), 'Dia Nacional de Zumbi e da Consciencia Negra'],
    [chaveData(ano, 12, 25), 'Natal']
  ]);

  feriados.set(chaveDataUtc(adicionarDiasUtc(pascoa, -48)), 'Carnaval');
  feriados.set(chaveDataUtc(adicionarDiasUtc(pascoa, -47)), 'Carnaval');
  feriados.set(
    chaveDataUtc(adicionarDiasUtc(pascoa, -2)),
    'Sexta-feira da Paixao'
  );
  feriados.set(
    chaveDataUtc(adicionarDiasUtc(pascoa, 60)),
    'Corpus Christi'
  );

  return feriados;
}

function partesDataSaoPaulo(data: Date) {
  const partes = new Intl.DateTimeFormat('en-US', {
    timeZone: FUSO_HORARIO,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short'
  }).formatToParts(data);
  const valores = Object.fromEntries(
    partes.map((parte) => [parte.type, parte.value])
  );

  return {
    ano: Number(valores.year),
    mes: Number(valores.month),
    dia: Number(valores.day),
    diaSemana: valores.weekday
  };
}

export function verificarDiaUtilComercial(data = new Date()): SituacaoDiaUtil {
  const partes = partesDataSaoPaulo(data);
  const dataLocal = chaveData(partes.ano, partes.mes, partes.dia);

  if (partes.diaSemana === 'Sat' || partes.diaSemana === 'Sun') {
    return {
      data: dataLocal,
      diaUtil: false,
      motivo: 'fim_de_semana',
      descricao: partes.diaSemana === 'Sat' ? 'Sabado' : 'Domingo'
    };
  }

  const feriado = feriadosComerciais(partes.ano).get(dataLocal);

  if (feriado) {
    return {
      data: dataLocal,
      diaUtil: false,
      motivo: 'feriado',
      descricao: feriado
    };
  }

  return {
    data: dataLocal,
    diaUtil: true,
    motivo: 'dia_util',
    descricao: null
  };
}
