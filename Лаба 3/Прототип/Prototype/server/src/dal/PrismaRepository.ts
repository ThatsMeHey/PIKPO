import { PrismaClient } from '@prisma/client';
import { IRepository, CreateExpenseData } from './IRepository';
import {
  ExpenseDTO,
  GroupDetailsDTO,
  PaymentDTO,
  SplitType,
  UserDTO,
} from '../types';

export class PrismaRepository implements IRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findOrCreateUserByVk(vkId: string, name: string, phone: string): Promise<UserDTO> {
    const existing = await this.prisma.user.findUnique({ where: { vkId } });
    if (existing) {
      const updated = await this.prisma.user.update({
        where: { id: existing.id },
        data: { name, phone: phone || existing.phone },
      });
      return { id: updated.id, vkId: updated.vkId, name: updated.name, phone: updated.phone };
    }
    const created = await this.prisma.user.create({
      data: { vkId, name, phone },
    });
    return { id: created.id, vkId: created.vkId, name: created.name, phone: created.phone };
  }

  async findUserByVkId(vkId: string): Promise<UserDTO | null> {
    const u = await this.prisma.user.findUnique({ where: { vkId } });
    return u ? { id: u.id, vkId: u.vkId, name: u.name, phone: u.phone } : null;
  }

  async findUserById(id: string): Promise<UserDTO | null> {
    const u = await this.prisma.user.findUnique({ where: { id } });
    return u ? { id: u.id, vkId: u.vkId, name: u.name, phone: u.phone } : null;
  }

  async createGuestMember(groupId: string, name: string, phone = ''): Promise<UserDTO> {
    const vkId = `manual_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const user = await this.prisma.user.create({
      data: { vkId, name, phone },
    });
    await this.prisma.membership.create({
      data: { groupId, userId: user.id, role: 'MEMBER' },
    });
    return { id: user.id, vkId: user.vkId, name: user.name, phone: user.phone };
  }

  async createGroup(name: string, creatorId: string, inviteToken: string) {
    const group = await this.prisma.group.create({
      data: {
        name,
        inviteToken,
        createdBy: creatorId,
        memberships: {
          create: { userId: creatorId, role: 'ADMIN' },
        },
      },
    });
    return { id: group.id, name: group.name, inviteToken: group.inviteToken };
  }

  async getUserGroups(userId: string) {
    const memberships = await this.prisma.membership.findMany({
      where: { userId },
      include: {
        group: {
          include: {
            _count: { select: { memberships: true, expenses: true } },
          },
        },
      },
    });
    return memberships.map((m) => ({
      id: m.group.id,
      name: m.group.name,
      role: m.role,
      membersCount: m.group._count.memberships,
      expensesCount: m.group._count.expenses,
    }));
  }

  async getGroupDetails(groupId: string): Promise<GroupDetailsDTO | null> {
    const g = await this.prisma.group.findUnique({
      where: { id: groupId },
      include: {
        memberships: { include: { user: true }, orderBy: { joinedAt: 'asc' } },
        expenses: {
          include: {
            shares: true,
            items: { include: { assignees: true } },
          },
          orderBy: { createdAt: 'asc' },
        },
        payments: { orderBy: { createdAt: 'asc' } },
      },
    });
    if (!g) return null;

    return {
      id: g.id,
      name: g.name,
      inviteToken: g.inviteToken,
      members: g.memberships.map((m) => ({
        id: m.user.id,
        name: m.user.name,
        phone: m.user.phone,
        role: m.role,
      })),
      expenses: g.expenses.map((e) => {
        const shares: Record<string, number> = {};
        for (const s of e.shares) {
          shares[s.userId] = Number(s.shareAmount);
        }
        return {
          id: e.id,
          groupId: e.groupId,
          payerId: e.payerId,
          amount: Number(e.amount),
          description: e.description,
          splitType: e.splitType as SplitType,
          shares,
          items: e.items.length
            ? e.items.map((it) => ({
                name: it.name,
                total: Number(it.total),
                assignees: it.assignees.map((a) => a.userId),
              }))
            : undefined,
          createdAt: e.createdAt.toISOString(),
        };
      }),
      payments: g.payments.map((p) => ({
        id: p.id,
        groupId: p.groupId,
        fromId: p.fromId,
        toId: p.toId,
        amount: Number(p.amount),
        sbpLink: p.sbpLink,
        status: p.status,
        createdAt: p.createdAt.toISOString(),
      })),
    };
  }

  async findGroupByInviteToken(token: string) {
    const g = await this.prisma.group.findUnique({ where: { inviteToken: token } });
    return g ? { id: g.id, name: g.name } : null;
  }

  async isGroupMember(groupId: string, userId: string): Promise<boolean> {
    const m = await this.prisma.membership.findUnique({
      where: { userId_groupId: { userId, groupId } },
    });
    return Boolean(m);
  }

  async addGroupMember(groupId: string, userId: string, role = 'MEMBER'): Promise<void> {
    await this.prisma.membership.upsert({
      where: { userId_groupId: { userId, groupId } },
      update: {},
      create: { groupId, userId, role },
    });
  }

  async createExpense(data: CreateExpenseData): Promise<ExpenseDTO> {
    const created = await this.prisma.$transaction(async (tx) => {
      const expense = await tx.expense.create({
        data: {
          groupId: data.groupId,
          payerId: data.payerId,
          amount: data.amount,
          description: data.description,
          splitType: data.splitType,
          shares: {
            create: Object.entries(data.shares).map(([userId, shareAmount]) => ({
              userId,
              shareAmount,
            })),
          },
        },
      });

      if (data.items && data.items.length > 0) {
        for (const item of data.items) {
          await tx.expenseItem.create({
            data: {
              expenseId: expense.id,
              name: item.name,
              total: item.total,
              assignees: {
                create: item.assignees.map((userId) => ({ userId })),
              },
            },
          });
        }
      }

      return expense;
    });

    return {
      id: created.id,
      groupId: created.groupId,
      payerId: created.payerId,
      amount: Number(created.amount),
      description: created.description,
      splitType: created.splitType as SplitType,
      shares: data.shares,
      items: data.items,
      createdAt: created.createdAt.toISOString(),
    };
  }

  async deleteExpense(groupId: string, expenseId: string): Promise<boolean> {
    const existing = await this.prisma.expense.findFirst({
      where: { id: expenseId, groupId },
    });
    if (!existing) return false;
    await this.prisma.expense.delete({ where: { id: expenseId } });
    return true;
  }

  async createPayment(
    groupId: string,
    fromId: string,
    toId: string,
    amount: number,
    sbpLink: string
  ): Promise<PaymentDTO> {
    const p = await this.prisma.payment.create({
      data: {
        groupId,
        fromId,
        toId,
        amount,
        sbpLink,
        status: 'COMPLETED',
      },
    });
    return {
      id: p.id,
      groupId: p.groupId,
      fromId: p.fromId,
      toId: p.toId,
      amount: Number(p.amount),
      sbpLink: p.sbpLink,
      status: p.status,
      createdAt: p.createdAt.toISOString(),
    };
  }
}