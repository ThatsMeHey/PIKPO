
import { IRepository } from '../../dal/IRepository';
import { IIntegrations } from '../integrations/IntegrationService';
import { GroupService } from '../groups/GroupService';
import { AppError } from '../../errors';
import { DebtTransfer, GroupDetailsDTO } from '../../types';

export interface IBalances {
  calculateBalances(group: GroupDetailsDTO): Record<string, number>;
  calculatePairwiseDebts(group: GroupDetailsDTO): DebtTransfer[];
  minimizeDebts(group: GroupDetailsDTO): DebtTransfer[];
}

export interface PaymentInput {
  group_id: string;
  from_id: string;
  to_id: string;
  amount: number;
  sbp_link?: string;
}

function round2(v: number): number {
  return Math.round((Number(v) || 0) * 100) / 100;
}

export class BalanceService implements IBalances {
  constructor(
    private readonly repo: IRepository,
    private readonly groupService: GroupService,
    private readonly integrations: IIntegrations
  ) {}

  async createSbpLink(userId: string, input: PaymentInput) {
    const details = await this.groupService.getGroupDetails(input.group_id, userId);

    const receiver = details.members.find((m) => m.id === input.to_id);
    const sender = details.members.find((m) => m.id === input.from_id);

    if (!receiver || !sender) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        'Отправитель и получатель должны состоять в группе'
      );
    }

    return this.integrations.generateSbpPayment(
      receiver.name,
      receiver.phone,
      Number(input.amount)
    );
  }

  async recordPayment(userId: string, input: PaymentInput) {
    await this.groupService.assertMember(input.group_id, userId);

    const amount = round2(input.amount);

    if (!(amount > 0)) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        'Сумма платежа должна быть больше 0'
      );
    }

    return this.repo.createPayment(
      input.group_id,
      input.from_id,
      input.to_id,
      amount,
      input.sbp_link || ''
    );
  }

  calculateBalances(group: GroupDetailsDTO): Record<string, number> {
    const bal: Record<string, number> = {};

    for (const m of group.members) {
      bal[m.id] = 0;
    }

    for (const e of group.expenses) {
      if (bal[e.payerId] === undefined) bal[e.payerId] = 0;
      bal[e.payerId] += e.amount;

      for (const [uid, share] of Object.entries(e.shares)) {
        if (bal[uid] === undefined) bal[uid] = 0;
        bal[uid] -= share;
      }
    }

    for (const p of group.payments) {
      if (p.status !== 'COMPLETED') continue;
      if (bal[p.fromId] === undefined) bal[p.fromId] = 0;
      if (bal[p.toId] === undefined) bal[p.toId] = 0;
      bal[p.fromId] += p.amount;
      bal[p.toId] -= p.amount;
    }

    for (const k of Object.keys(bal)) {
      bal[k] = round2(bal[k]);
    }

    return bal;
  }

  calculatePairwiseDebts(group: GroupDetailsDTO): DebtTransfer[] {
    const net: Record<string, number> = {};
    const seen = new Set<string>();
    const out: DebtTransfer[] = [];

    const add = (a: string, b: string, amt: number) => {
      net[`${a}|${b}`] = (net[`${a}|${b}`] || 0) + amt;
      net[`${b}|${a}`] = (net[`${b}|${a}`] || 0) - amt;
    };

    for (const e of group.expenses) {
      for (const [uid, share] of Object.entries(e.shares)) {
        if (uid === e.payerId) continue;
        add(uid, e.payerId, share);
      }
    }

    for (const p of group.payments) {
      if (p.status !== 'COMPLETED') continue;
      add(p.fromId, p.toId, -p.amount);
    }

    for (const key of Object.keys(net)) {
      if (seen.has(key)) continue;

      const [a, b] = key.split('|');
      const v = net[key];

      seen.add(key);
      seen.add(`${b}|${a}`);

      if (v > 0.01) {
        out.push({ fromId: a, toId: b, amount: round2(v) });
      }
    }

    return out;
  }

  minimizeDebts(group: GroupDetailsDTO): DebtTransfer[] {
    const bal = this.calculateBalances(group);
    const creditors: Array<{ id: string; amount: number }> = [];
    const debtors: Array<{ id: string; amount: number }> = [];

    for (const m of group.members) {
      const v = bal[m.id] || 0;

      if (v > 0.01) creditors.push({ id: m.id, amount: v });
      else if (v < -0.01) debtors.push({ id: m.id, amount: -v });
    }

    creditors.sort((a, b) => b.amount - a.amount);
    debtors.sort((a, b) => b.amount - a.amount);

    const out: DebtTransfer[] = [];
    let i = 0;
    let j = 0;

    while (i < debtors.length && j < creditors.length) {
      const d = debtors[i];
      const c = creditors[j];
      const transfer = Math.min(d.amount, c.amount);

      if (transfer > 0.01) {
        out.push({ fromId: d.id, toId: c.id, amount: round2(transfer) });
      }

      d.amount = round2(d.amount - transfer);
      c.amount = round2(c.amount - transfer);

      if (d.amount < 0.01) i++;
      if (c.amount < 0.01) j++;
    }

    return out;
  }
}
