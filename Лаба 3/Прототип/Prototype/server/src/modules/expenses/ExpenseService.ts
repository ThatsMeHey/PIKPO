
import { z } from 'zod';
import { IRepository } from '../../dal/IRepository';
import { GroupService } from '../groups/GroupService';
import { SplitStrategyFactory } from './strategies/SplitStrategy';
import { AppError } from '../../errors';
import { SplitType } from '../../types';

const createExpenseSchema = z.object({
  amount: z.number().positive('Сумма траты должна быть больше 0'),
  description: z.string().trim().min(1, 'Описание траты обязательно').max(200),
  payer_id: z.string().min(1, 'Не указан плательщик'),
  split_type: z.enum(['equal', 'exact', 'percent', 'shares', 'items']),
  shares: z.record(z.string(), z.number()).optional(),
  items: z
    .array(
      z.object({
        name: z.string().min(1),
        total: z.number().positive(),
        assignees: z.array(z.string().min(1)),
      })
    )
    .optional(),
});

export class ExpenseService {
  constructor(
    private readonly repo: IRepository,
    private readonly groupService: GroupService
  ) {}

  async addExpense(groupId: string, requesterId: string, rawBody: unknown) {
    const group = await this.groupService.getGroupDetails(groupId, requesterId);

    const parsed = createExpenseSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message || 'Ошибка валидации траты',
        parsed.error.flatten()
      );
    }

    const data = parsed.data;
    const memberIds = group.members.map((m) => m.id);

    if (!memberIds.includes(data.payer_id)) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Плательщик обязан состоять в группе');
    }

    const amount = Math.round(data.amount * 100) / 100;
    const strategy = SplitStrategyFactory.get(data.split_type as SplitType);

    const computedShares = strategy.calculate({
      amount,
      memberIds,
      rawShares: data.shares,
      items: data.items,
    });

    return this.repo.createExpense({
      groupId,
      payerId: data.payer_id,
      amount,
      description: data.description,
      splitType: data.split_type as SplitType,
      shares: computedShares,
      items: data.items,
    });
  }

  async removeExpense(groupId: string, expenseId: string, requesterId: string) {
    await this.groupService.assertMember(groupId, requesterId);

    const deleted = await this.repo.deleteExpense(groupId, expenseId);

    if (!deleted) {
      throw new AppError(404, 'EXPENSE_NOT_FOUND', 'Трата не найдена');
    }

    return deleted;
  }
}
