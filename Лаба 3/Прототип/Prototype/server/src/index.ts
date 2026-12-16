
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { PrismaRepository } from './dal/PrismaRepository';
import { AuthService } from './modules/auth/AuthService';
import { GroupService } from './modules/groups/GroupService';
import { BalanceService } from './modules/balances/BalanceService';
import { ExpenseFacade } from './modules/expenses/ExpenseFacade';
import { FnsReceiptParser } from './modules/integrations/FnsReceiptParser';
import { ZhkhReceiptParser } from './modules/integrations/ZhkhReceiptParser';
import { SbpPaymentLinkGenerator } from './modules/integrations/SbpPaymentLinkGenerator';
import { IntegrationService } from './modules/integrations/IntegrationService';
import { ReportService } from './modules/reports/ReportService';
import { createApp } from './app';

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';

const prisma = new PrismaClient();
const repo = new PrismaRepository(prisma);

const authService = new AuthService(repo);
const groupService = new GroupService(repo);

const integrationService = new IntegrationService(
  new FnsReceiptParser(),
  new ZhkhReceiptParser(),
  new SbpPaymentLinkGenerator()
);

const balanceService = new BalanceService(repo, groupService, integrationService);
const expenseFacade = new ExpenseFacade(repo, groupService, balanceService);
const reportService = new ReportService(balanceService);

const app = createApp({
  authService,
  groupService,
  balanceService,
  expenseFacade,
  integrationService,
  reportService,
});

app.listen(PORT, HOST, () => {
  console.log(`Splitka API running on http://${HOST}:${PORT}`);
  console.log(`Allowed origins: ${process.env.FRONTEND_ORIGIN || 'default'}`);
});
