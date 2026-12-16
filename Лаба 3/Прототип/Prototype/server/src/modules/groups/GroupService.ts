import crypto from 'crypto';
import { IRepository } from '../../dal/IRepository';
import { IBalances } from '../balances/BalanceService';
import { AppError } from '../../errors';

export class GroupService {
  constructor(private readonly repo: IRepository) {}

  async createGroup(name: string, creatorId: string) {
    const trimmed = (name || '').trim();
    if (trimmed.length < 2 || trimmed.length > 50) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Название группы должно быть от 2 до 50 символов');
    }
    const inviteToken = crypto.randomBytes(16).toString('hex');
    return this.repo.createGroup(trimmed, creatorId, inviteToken);
  }

  async assertMember(groupId: string, userId: string): Promise<void> {
    const details = await this.repo.getGroupDetails(groupId);
    if (!details) {
      throw new AppError(404, 'GROUP_NOT_FOUND', 'Группа не найдена');
    }
    const isMember = await this.repo.isGroupMember(groupId, userId);
    if (!isMember) {
      throw new AppError(403, 'FORBIDDEN', 'Доступ запрещён: вы не являетесь участником группы');
    }
  }

  async getGroupDetails(groupId: string, userId: string) {
    await this.assertMember(groupId, userId);
    const details = await this.repo.getGroupDetails(groupId);
    if (!details) {
      throw new AppError(404, 'GROUP_NOT_FOUND', 'Группа не найдена');
    }
    return details;
  }

  async getUserGroupsWithBalances(userId: string, balances: IBalances) {
    const groups = await this.repo.getUserGroups(userId);
    return Promise.all(
      groups.map(async (g) => {
        const details = await this.repo.getGroupDetails(g.id);
        const bal = details ? balances.calculateBalances(details) : {};
        return { ...g, my_balance: bal[userId] || 0 };
      })
    );
  }

  async joinByToken(inviteToken: string, userId: string) {
    const found = await this.repo.findGroupByInviteToken(inviteToken);
    if (!found) {
      throw new AppError(404, 'GROUP_NOT_FOUND', 'Пригласительная ссылка недействительна');
    }
    await this.repo.addGroupMember(found.id, userId, 'MEMBER');
    return { group_id: found.id };
  }
}