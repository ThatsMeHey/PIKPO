export function fmt(v: number | string): string {
  return (Number(v) || 0).toLocaleString('ru-RU', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }) + ' ₽';
}

export function fmtS(v: number | string): string {
  const n = Number(v) || 0;
  return (n > 0 ? '+' : '') + fmt(n);
}

const SPLIT_LABELS: Record<string, string> = {
  equal: 'поровну',
  exact: 'точные суммы',
  percent: 'проценты',
  shares: 'по долям',
  items: 'по позициям чека',
};

export function splitLabel(t: string): string {
  return SPLIT_LABELS[t] || t;
}