export type SplitType = 'equal' | 'exact' | 'percent' | 'shares' | 'items';

export interface UserDTO {
  id: string;
  vkId: string;
  name: string;
  phone: string;
}

export interface GroupMemberDTO {
  id: string;
  name: string;
  phone: string;
  role: string;
}

export interface ExpenseItemInput {
  name: string;
  total: number;
  assignees: string[];
}

export interface ExpenseDTO {
  id: string;
  groupId: string;
  payerId: string;
  amount: number;
  description: string;
  splitType: SplitType;
  shares: Record<string, number>;
  items?: ExpenseItemInput[];
  createdAt: string;
}

export interface PaymentDTO {
  id: string;
  groupId: string;
  fromId: string;
  toId: string;
  amount: number;
  sbpLink: string;
  status: string;
  createdAt: string;
}

export interface GroupDetailsDTO {
  id: string;
  name: string;
  inviteToken: string;
  members: GroupMemberDTO[];
  expenses: ExpenseDTO[];
  payments: PaymentDTO[];
}

export interface DebtTransfer {
  fromId: string;
  toId: string;
  amount: number;
}

export interface ReceiptItem {
  name: string;
  total: number;
}