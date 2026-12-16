import { AppError } from '../../../errors';
import { ExpenseItemInput, SplitType } from '../../../types';

export interface SplitInput {
  amount: number;
  memberIds: string[];
  rawShares?: Record<string, number>;
  items?: ExpenseItemInput[];
}

export interface SplitStrategy {
  calculate(input: SplitInput): Record<string, number>;
}

function round2(v: number): number {
  return Math.round((Number(v) || 0) * 100) / 100;
}

function fixRounding(shares: Record<string, number>, total: number, keys: string[]): void {
  if (!keys.length) return;
  const sum = round2(keys.reduce((acc, k) => acc + (shares[k] || 0), 0));
  const diff = round2(total - sum);
  if (Math.abs(diff) >= 0.01) {
    const last = keys[keys.length - 1];
    shares[last] = round2((shares[last] || 0) + diff);
  }
}

export class EqualSplitStrategy implements SplitStrategy {
  calculate(input: SplitInput): Record<string, number> {
    const selected = input.rawShares
      ? Object.keys(input.rawShares).filter((id) => (input.rawShares?.[id] ?? 0) > 0)
      : input.memberIds;

    if (!selected.length) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Для деления поровну выберите хотя бы одного участника');
    }
    for (const id of selected) {
      if (!input.memberIds.includes(id)) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Указан участник, не состоящий в группе');
      }
    }

    const base = round2(input.amount / selected.length);
    const shares: Record<string, number> = {};
    for (const id of selected) {
      shares[id] = base;
    }
    fixRounding(shares, input.amount, selected);
    return shares;
  }
}

export class ExactSplitStrategy implements SplitStrategy {
  calculate(input: SplitInput): Record<string, number> {
    const raw = input.rawShares || {};
    const shares: Record<string, number> = {};
    let sum = 0;

    for (const [uid, val] of Object.entries(raw)) {
      if (!input.memberIds.includes(uid)) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Указан участник, не состоящий в группе');
      }
      const v = round2(val);
      if (v < 0) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Доли не могут быть отрицательными');
      }
      if (v > 0) {
        shares[uid] = v;
        sum = round2(sum + v);
      }
    }

    if (Math.abs(sum - input.amount) > 0.01) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        `Сумма долей (${sum.toFixed(2)}) не совпадает с суммой траты (${input.amount.toFixed(2)})`
      );
    }
    const keys = Object.keys(shares);
    if (!keys.length) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Все доли нулевые');
    }
    fixRounding(shares, input.amount, keys);
    return shares;
  }
}

export class PercentSplitStrategy implements SplitStrategy {
  calculate(input: SplitInput): Record<string, number> {
    const raw = input.rawShares || {};
    let percentSum = 0;
    const keys: string[] = [];

    for (const [uid, val] of Object.entries(raw)) {
      if (!input.memberIds.includes(uid)) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Указан участник, не состоящий в группе');
      }
      if (val < 0) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Проценты не могут быть отрицательными');
      }
      percentSum = round2(percentSum + val);
      if (val > 0) keys.push(uid);
    }

    if (Math.abs(percentSum - 100) > 0.01) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        `Сумма процентов должна равняться 100% (сейчас ${percentSum.toFixed(2)}%)`
      );
    }
    if (!keys.length) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Не распределены проценты');
    }

    const shares: Record<string, number> = {};
    for (const uid of keys) {
      shares[uid] = round2((input.amount * raw[uid]) / 100);
    }
    fixRounding(shares, input.amount, keys);
    return shares;
  }
}

export class SharesSplitStrategy implements SplitStrategy {
  calculate(input: SplitInput): Record<string, number> {
    const raw = input.rawShares || {};
    let weightSum = 0;
    const keys: string[] = [];

    for (const [uid, val] of Object.entries(raw)) {
      if (!input.memberIds.includes(uid)) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Указан участник, не состоящий в группе');
      }
      if (val < 0) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Веса долей не могут быть отрицательными');
      }
      if (val > 0) {
        weightSum = round2(weightSum + val);
        keys.push(uid);
      }
    }

    if (weightSum <= 0 || !keys.length) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Укажите хотя бы один вес больше 0');
    }

    const shares: Record<string, number> = {};
    for (const uid of keys) {
      shares[uid] = round2(input.amount * (raw[uid] / weightSum));
    }
    fixRounding(shares, input.amount, keys);
    return shares;
  }
}

export class ItemsSplitStrategy implements SplitStrategy {
  calculate(input: SplitInput): Record<string, number> {
    const items = input.items || [];
    if (!items.length) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Список позиций чека пуст');
    }
    const shares: Record<string, number> = {};
    let calcTotal = 0;

    for (const item of items) {
      if (!item.assignees || !item.assignees.length) {
        throw new AppError(400, 'VALIDATION_ERROR', `Позиция «${item.name}» не привязана ни к одному участнику`);
      }
      const perPerson = round2(item.total / item.assignees.length);
      for (const uid of item.assignees) {
        if (!input.memberIds.includes(uid)) {
          throw new AppError(400, 'VALIDATION_ERROR', 'Указан участник, не состоящий в группе');
        }
        shares[uid] = round2((shares[uid] || 0) + perPerson);
      }
      calcTotal = round2(calcTotal + item.total);
    }

    const keys = Object.keys(shares);
    fixRounding(shares, calcTotal, keys);
    return shares;
  }
}

export class SplitStrategyFactory {
  private static readonly strategies: Record<SplitType, SplitStrategy> = {
    equal: new EqualSplitStrategy(),
    exact: new ExactSplitStrategy(),
    percent: new PercentSplitStrategy(),
    shares: new SharesSplitStrategy(),
    items: new ItemsSplitStrategy(),
  };

  static get(type: SplitType): SplitStrategy {
    const strategy = this.strategies[type];
    if (!strategy) {
      throw new AppError(400, 'VALIDATION_ERROR', `Неизвестный режим деления: ${type}`);
    }
    return strategy;
  }
}