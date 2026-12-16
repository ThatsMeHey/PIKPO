import { test, expect, vi } from 'vitest';
import {
  EqualSplitStrategy,
  ExactSplitStrategy,
  PercentSplitStrategy,
} from '../../src/modules/expenses/strategies/SplitStrategy';
import { BalanceService } from '../../src/modules/balances/BalanceService';
import { FnsAdapter } from '../../src/modules/integrations/adapters/FnsAdapter';
import { ZhkhAdapter } from '../../src/modules/integrations/adapters/ZhkhAdapter';
import { SbpAdapter } from '../../src/modules/integrations/adapters/SbpAdapter';
import { AuthService } from '../../src/modules/auth/AuthService';
import { GroupDetailsDTO } from '../../src/types';

const members = ['u1', 'u2', 'u3'];

test('EqualSplitStrategy: 100 на троих с распределением копеек', () => {
  const shares = new EqualSplitStrategy().calculate({
    amount: 100,
    memberIds: members,
  });
  expect(shares).toEqual({ u1: 33.33, u2: 33.33, u3: 33.34 });
});

test('ExactSplitStrategy: сумма долей не равна трате → ошибка', () => {
  expect(() =>
    new ExactSplitStrategy().calculate({
      amount: 100,
      memberIds: ['u1', 'u2'],
      rawShares: { u1: 60, u2: 30 },
    })
  ).toThrow(/не совпадает/);
});

test('PercentSplitStrategy: проценты → доли', () => {
  const shares = new PercentSplitStrategy().calculate({
    amount: 200,
    memberIds: ['u1', 'u2'],
    rawShares: { u1: 25, u2: 75 },
  });
  expect(shares).toEqual({ u1: 50, u2: 150 });
});

test('BalanceService: сумма балансов всегда 0', () => {
  const group: GroupDetailsDTO = {
    id: 'g1',
    name: 'Test',
    inviteToken: 'tok',
    members: [
      { id: 'u1', name: 'A', phone: '', role: 'ADMIN' },
      { id: 'u2', name: 'B', phone: '', role: 'MEMBER' },
    ],
    expenses: [
      {
        id: 'e1',
        groupId: 'g1',
        payerId: 'u1',
        amount: 100,
        description: 'Pizza',
        splitType: 'equal',
        shares: { u1: 50, u2: 50 },
        createdAt: new Date().toISOString(),
      },
    ],
    payments: [],
  };
  const bal = new BalanceService().calculateBalances(group);
  expect(bal).toEqual({ u1: 50, u2: -50 });
  expect(Object.values(bal).reduce((a, b) => a + b, 0)).toBe(0);
});

test('FnsAdapter: парсит JSON-чек ФНС', async () => {
  const items = await new FnsAdapter().parseQr(
    JSON.stringify({
      items: [
        { name: 'Milk', total: 89.9 },
        { name: 'Bread', total: 65 },
      ],
    })
  );
  expect(items).toEqual([
    { name: 'Milk', total: 89.9 },
    { name: 'Bread', total: 65 },
  ]);
});

test('ZhkhAdapter: парсит ГОСТ Р 56042-2014', async () => {
  const items = await new ZhkhAdapter().parseQr(
    'ST00012|Sum=12345|Purpose=Холодная вода'
  );
  expect(items).toEqual([{ name: 'Холодная вода', total: 123.45 }]);
});

test('SbpAdapter: генерирует Deep Link с суммой', async () => {
  const res = await new SbpAdapter().createSbpLink('Alice', '+79001234567', 150);
  expect(res.sbp_link).toContain('qr.nspk.ru');
  expect(res.sbp_link).toContain('sum=150.00');
  expect(res.qr_code).toContain('SBP_QR:');
});

test('AuthService: поддельный JWT отклоняется', () => {
  const fakeRepo = { findOrCreateUserByVk: vi.fn() } as any;
  const auth = new AuthService(fakeRepo);
  expect(() => auth.verifyToken('not-a-jwt')).toThrow();
});