import { GroupDetailsDTO } from '../../types';
import { IBalances } from '../balances/BalanceService';

const SPLIT_LABELS: Record<string, string> = {
  equal: 'поровну',
  exact: 'точные суммы',
  percent: 'проценты',
  shares: 'по долям',
  items: 'по позициям чека',
};

export class ReportService {
  constructor(private readonly balanceService: IBalances) {}

  generateCsv(group: GroupDetailsDTO): string {
    const memberMap = new Map(group.members.map((m) => [m.id, m.name]));
    const lines: string[][] = [['Дата', 'Описание', 'Плательщик', 'Сумма', 'Способ деления']];

    for (const e of group.expenses) {
      lines.push([
        new Date(e.createdAt).toLocaleString('ru-RU'),
        e.description,
        memberMap.get(e.payerId) || '—',
        e.amount.toFixed(2),
        SPLIT_LABELS[e.splitType] || e.splitType,
      ]);
    }

    lines.push([]);
    lines.push(['Балансы участников', 'Итоговый баланс']);
    const balances = this.balanceService.calculateBalances(group);
    for (const m of group.members) {
      lines.push([m.name, (balances[m.id] || 0).toFixed(2)]);
    }

    lines.push([]);
    lines.push(['Дата платежа', 'Перевод СБП', 'Сумма']);
    for (const p of group.payments) {
      lines.push([
        new Date(p.createdAt).toLocaleString('ru-RU'),
        `${memberMap.get(p.fromId) || '?'} -> ${memberMap.get(p.toId) || '?'}`,
        p.amount.toFixed(2),
      ]);
    }

    const body = lines
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(';'))
      .join('\r\n');

    return `\ufeff${body}`;
  }
}