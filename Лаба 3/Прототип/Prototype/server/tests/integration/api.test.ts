import 'dotenv/config';
import { beforeAll, afterAll, test, expect } from 'vitest';
import request from 'supertest';
import { PrismaClient } from '@prisma/client';
import { PrismaRepository } from '../../src/dal/PrismaRepository';
import { AuthService } from '../../src/modules/auth/AuthService';
import { GroupService } from '../../src/modules/groups/GroupService';
import { BalanceService } from '../../src/modules/balances/BalanceService';
import { ExpenseFacade } from '../../src/modules/expenses/ExpenseFacade';
import { IntegrationService } from '../../src/modules/integrations/IntegrationService';
import { FnsAdapter } from '../../src/modules/integrations/adapters/FnsAdapter';
import { ZhkhAdapter } from '../../src/modules/integrations/adapters/ZhkhAdapter';
import { SbpAdapter } from '../../src/modules/integrations/adapters/SbpAdapter';
import { ReportService } from '../../src/modules/reports/ReportService';
import { createApp } from '../../src/app';

const prisma = new PrismaClient();
let app: ReturnType<typeof createApp>;

beforeAll(async () => {
  await prisma.payment.deleteMany();
  await prisma.itemAssignee.deleteMany();
  await prisma.expenseItem.deleteMany();
  await prisma.expenseShare.deleteMany();
  await prisma.expense.deleteMany();
  await prisma.membership.deleteMany();
  await prisma.group.deleteMany();
  await prisma.user.deleteMany();

  const repo = new PrismaRepository(prisma);
  const authService = new AuthService(repo);
  const groupService = new GroupService(repo);

  const integrationService = new IntegrationService(
    new FnsAdapter(),
    new ZhkhAdapter(),
    new SbpAdapter()
  );

  const balanceService = new BalanceService(repo, groupService, integrationService);
  const expenseFacade = new ExpenseFacade(repo, groupService, balanceService);
  const reportService = new ReportService(balanceService);

  app = createApp({
    authService,
    groupService,
    balanceService,
    expenseFacade,
    integrationService,
    reportService,
  });
});

afterAll(async () => {
  await prisma.$disconnect();
});

test('сценарий 1: вход → создание группы → join по invite-токену', async () => {
  const alice = await request(app)
    .post('/api/auth/vk')
    .send({ code: 'a1', name: 'Alice' });
  const bob = await request(app)
    .post('/api/auth/vk')
    .send({ code: 'b1', name: 'Bob' });

  expect(alice.body.access_token).toBeTruthy();
  expect(bob.body.access_token).toBeTruthy();

  const group = await request(app)
    .post('/api/groups')
    .set('Authorization', `Bearer ${alice.body.access_token}`)
    .send({ name: 'Поездка' });
  expect(group.status).toBe(201);
  expect(group.body.inviteToken).toBeTruthy();

  const join = await request(app)
    .post('/api/groups/join')
    .set('Authorization', `Bearer ${bob.body.access_token}`)
    .send({ invite_token: group.body.inviteToken });
  expect(join.status).toBe(200);
  expect(join.body.group_id).toBe(group.body.id);

  const bobGroups = await request(app)
    .get('/api/groups')
    .set('Authorization', `Bearer ${bob.body.access_token}`);
  expect(bobGroups.body).toHaveLength(1);
  expect(bobGroups.body[0].id).toBe(group.body.id);
});

test('сценарий 2: добавление траты → баланс +50 / -50 у участников', async () => {
  const alice = await request(app)
    .post('/api/auth/vk')
    .send({ code: 'a2', name: 'Alice2' });
  const bob = await request(app)
    .post('/api/auth/vk')
    .send({ code: 'b2', name: 'Bob2' });

  const group = await request(app)
    .post('/api/groups')
    .set('Authorization', `Bearer ${alice.body.access_token}`)
    .send({ name: 'Ужин' });

  await request(app)
    .post('/api/groups/join')
    .set('Authorization', `Bearer ${bob.body.access_token}`)
    .send({ invite_token: group.body.inviteToken });

  const expense = await request(app)
    .post(`/api/groups/${group.body.id}/expenses`)
    .set('Authorization', `Bearer ${alice.body.access_token}`)
    .send({
      amount: 100,
      description: 'Пицца',
      payer_id: alice.body.user.id,
      split_type: 'equal',
      shares: {
        [alice.body.user.id]: 1,
        [bob.body.user.id]: 1,
      },
    });
  expect(expense.status).toBe(201);

  const balances = await request(app)
    .get(`/api/groups/${group.body.id}/balances`)
    .set('Authorization', `Bearer ${alice.body.access_token}`);

  expect(balances.body).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ user_id: alice.body.user.id, balance: 50 }),
      expect.objectContaining({ user_id: bob.body.user.id, balance: -50 }),
    ])
  );
});