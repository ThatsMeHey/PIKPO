import {
  ExpenseDTO,
  ExpenseItemInput,
  GroupDetailsDTO,
  PaymentDTO,
  SplitType,
  UserDTO,
} from '../types';

export interface CreateExpenseData {
  groupId: string;
  payerId: string;
  amount: number;
  description: string;
  splitType: SplitType;
  shares: Record<string, number>;
  items?: ExpenseItemInput[];
}

export interface IRepository {
  findOrCreateUserByVk(vkId: string, name: string, phone: string): Promise<UserDTO>;
  findUserByVkId(vkId: string): Promise<UserDTO | null>;
  findUserById(id: string): Promise<UserDTO | null>;
  createGuestMember(groupId: string, name: string, phone?: string): Promise<UserDTO>;
  createGroup(name: string, creatorId: string, inviteToken: string): Promise<{ id: string; name: string; inviteToken: string }>;
  getUserGroups(userId: string): Promise<Array<{ id: string; name: string; role: string; membersCount: number; expensesCount: number }>>;
  getGroupDetails(groupId: string): Promise<GroupDetailsDTO | null>;
  findGroupByInviteToken(token: string): Promise<{ id: string; name: string } | null>;
  isGroupMember(groupId: string, userId: string): Promise<boolean>;
  addGroupMember(groupId: string, userId: string, role?: string): Promise<void>;
  createExpense(data: CreateExpenseData): Promise<ExpenseDTO>;
  deleteExpense(groupId: string, expenseId: string): Promise<boolean>;
  createPayment(groupId: string, fromId: string, toId: string, amount: number, sbpLink: string): Promise<PaymentDTO>;
}