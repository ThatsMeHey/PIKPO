
import { ExpenseService } from './ExpenseService';
import { GroupService } from '../groups/GroupService';
import { IBalances } from '../balances/BalanceService';

export class ExpenseFacade {
  constructor(
    private readonly expenseService: ExpenseService,
    private readonly groupService: GroupService,
    private readonly balanceService: IBalances
  ) {}

  async addExpense(groupId: string, requesterId: string, rawBody: unknown) {
    const expense = await this.expenseService.addExpense(
      groupId,
      requesterId,
      rawBody
    );

    const updatedGroup = await this.groupService.getGroupDetails(groupId, requesterId);
    const balances = this.balanceService.calculateBalances(updatedGroup);

    return { id: expense.id, expense, balances };
  }

  async removeExpense(groupId: string, expenseId: string, requesterId: string) {
    await this.expenseService.removeExpense(groupId, expenseId, requesterId);

    const updatedGroup = await this.groupService.getGroupDetails(groupId, requesterId);
    const balances = this.balanceService.calculateBalances(updatedGroup);

    return { balances };
  }
}
