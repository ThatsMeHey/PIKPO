export interface User {
  id: string;
  vkId: string;
  name: string;
  phone: string;
}

export interface GroupSummary {
  id: string;
  name: string;
  role: string;
  membersCount: number;
  expensesCount: number;
  my_balance: number;
}

export interface GroupMember {
  id: string;
  name: string;
  phone: string;
  role: string;
}

export interface ExpenseItem {
  name: string;
  total: number;
  assignees: string[];
}

export interface Expense {
  id: string;
  groupId: string;
  payerId: string;
  amount: number;
  description: string;
  splitType: 'equal' | 'exact' | 'percent' | 'shares' | 'items';
  shares: Record<string, number>;
  items?: ExpenseItem[];
  createdAt: string;
}

export interface Payment {
  id: string;
  groupId: string;
  fromId: string;
  toId: string;
  amount: number;
  sbpLink: string;
  status: string;
  createdAt: string;
}

export interface GroupDetails {
  id: string;
  name: string;
  inviteToken: string;
  members: GroupMember[];
  expenses: Expense[];
  payments: Payment[];
}

export interface DebtTransfer {
  fromId: string;
  toId: string;
  amount: number;
}

const TOKEN_KEY = 'splitka_jwt';
const USER_KEY = 'splitka_user';
const THEME_KEY = 'splitka_theme';

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function getCurrentUser(): User | null {
  const raw = localStorage.getItem(USER_KEY);
  return raw ? JSON.parse(raw) : null;
}

export function saveSession(token: string, user: User) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

export type Theme = 'light' | 'dark';

export function getTheme(): Theme {
  const v = localStorage.getItem(THEME_KEY);
  return v === 'dark' ? 'dark' : 'light';
}

export function setTheme(t: Theme) {
  localStorage.setItem(THEME_KEY, t);
  document.documentElement.setAttribute('data-theme', t);
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(path, { ...options, headers });
  if (!res.ok) {
    let msg = `Ошибка ${res.status}`;
    try {
      const errData = await res.json();
      if (errData?.error?.message) msg = errData.error.message;
    } catch {}
    if (res.status === 401) {
      clearSession();
    }
    throw new Error(msg);
  }
  return res.json();
}

export const api = {
  loginVk(code: string, name: string, phone: string) {
    return request<{ access_token: string; user: User }>('/api/auth/vk', {
      method: 'POST',
      body: JSON.stringify({ code, name, phone }),
    });
  },
  registerPhone(phone: string, name: string) {
    return request<{ access_token: string; user: User }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ phone, name }),
    });
  },
  loginPhone(phone: string) {
    return request<{ access_token: string; user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ phone }),
    });
  },
  getGroups() {
    return request<GroupSummary[]>('/api/groups');
  },
  createGroup(name: string, members: string[] = []) {
    return request<{ id: string; name: string; inviteToken: string }>('/api/groups', {
      method: 'POST',
      body: JSON.stringify({ name, members }),
    });
  },
  joinGroup(invite_token: string) {
    return request<{ group_id: string }>('/api/groups/join', {
      method: 'POST',
      body: JSON.stringify({ invite_token }),
    });
  },
  getGroup(id: string) {
    return request<GroupDetails>(`/api/groups/${id}`);
  },
  addMember(groupId: string, name: string) {
    return request<GroupMember>(`/api/groups/${groupId}/members`, {
      method: 'POST',
      body: JSON.stringify({ name }),
    });
  },
  addExpense(groupId: string, payload: unknown) {
    return request(`/api/groups/${groupId}/expenses`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  deleteExpense(groupId: string, expenseId: string) {
    return request(`/api/groups/${groupId}/expenses/${expenseId}`, {
      method: 'DELETE',
    });
  },
  getDebts(groupId: string) {
    return request<{ pairwise: DebtTransfer[]; minimized: DebtTransfer[] }>(
      `/api/groups/${groupId}/debts`
    );
  },
  createPayLink(group_id: string, from_id: string, to_id: string, amount: number) {
    return request<{ sbp_link: string; qr_code: string }>('/api/debts/pay-link', {
      method: 'POST',
      body: JSON.stringify({ group_id, from_id, to_id, amount }),
    });
  },
  confirmPayment(group_id: string, from_id: string, to_id: string, amount: number, sbp_link: string) {
    return request<Payment>('/api/payments', {
      method: 'POST',
      body: JSON.stringify({ group_id, from_id, to_id, amount, sbp_link }),
    });
  },
  scanFns(qr_data: string) {
    return request<{ items: Array<{ name: string; total: number }> }>('/api/receipts/fns', {
      method: 'POST',
      body: JSON.stringify({ qr_data }),
    });
  },
  scanZhkh(qr_data: string) {
    return request<{ items: Array<{ name: string; total: number }> }>('/api/receipts/zhkh', {
      method: 'POST',
      body: JSON.stringify({ qr_data }),
    });
  },
  async downloadCsv(groupId: string, groupName: string) {
    const token = getToken();
    const res = await fetch(`/api/groups/${groupId}/report`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) throw new Error('Не удалось скачать отчёт');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${groupName || 'report'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  },
};