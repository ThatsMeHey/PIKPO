import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { createAuthMiddleware, AuthenticatedRequest } from './gateway/authMiddleware';
import { IAuth } from './modules/auth/AuthService';
import { GroupService } from './modules/groups/GroupService';
import { IBalances } from './modules/balances/BalanceService';
import { ExpenseFacade } from './modules/expenses/ExpenseFacade';
import { IIntegrations } from './modules/integrations/IntegrationService';
import { ReportService } from './modules/reports/ReportService';
import { AppError } from './errors';

export interface AppDependencies {
  authService: IAuth;
  groupService: GroupService;
  balanceService: IBalances;
  expenseFacade: ExpenseFacade;
  integrationService: IIntegrations;
  reportService: ReportService;
}

export function createApp(deps: AppDependencies): express.Express {
  const {
    authService,
    groupService,
    balanceService,
    expenseFacade,
    integrationService,
    reportService,
  } = deps;

  const requireAuth = createAuthMiddleware(authService);
  const app = express();

  const allowedOrigins = (
    process.env.FRONTEND_ORIGIN || 'http://localhost:5173,http://127.0.0.1:5173'
  )
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  app.use(
    cors({
      origin: (origin, cb) => {
        if (!origin) return cb(null, true);
        if (allowedOrigins.includes(origin)) return cb(null, true);
        return cb(new Error(`CORS: origin ${origin} not allowed`));
      },
      credentials: true,
    })
  );

  app.use(express.json());

  app.use(
    '/api',
    rateLimit({
      windowMs: 60 * 1000,
      max: 600,
      standardHeaders: true,
      legacyHeaders: false,
    })
  );

  const asyncHandler =
    (fn: (req: AuthenticatedRequest, res: Response, next: NextFunction) => Promise<unknown>) =>
    (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      Promise.resolve(fn(req, res, next)).catch(next);
    };

  // --- Аутентификация ---
  app.post(
    '/api/auth/vk',
    asyncHandler(async (req, res) => {
      const { code, name, phone } = req.body || {};
      const result = await authService.loginWithVk(code, name, phone);
      res.json(result);
    })
  );

  app.post(
    '/api/auth/register',
    asyncHandler(async (req, res) => {
      const { phone, name } = req.body || {};
      const result = await authService.registerWithPhone(phone, name);
      res.json(result);
    })
  );

  app.post(
    '/api/auth/login',
    asyncHandler(async (req, res) => {
      const { phone } = req.body || {};
      const result = await authService.loginWithPhone(phone);
      res.json(result);
    })
  );

  // --- Группы ---
  app.get(
    '/api/groups',
    requireAuth,
    asyncHandler(async (req, res) => {
      const result = await groupService.getUserGroupsWithBalances(req.userId!, balanceService);
      res.json(result);
    })
  );

  app.post(
    '/api/groups',
    requireAuth,
    asyncHandler(async (req, res) => {
      const { name } = req.body || {};
      const created = await groupService.createGroup(name, req.userId!);
      res.status(201).json(created);
    })
  );

  app.post(
    '/api/groups/join',
    requireAuth,
    asyncHandler(async (req, res) => {
      const { invite_token } = req.body || {};
      const result = await groupService.joinByToken(String(invite_token || ''), req.userId!);
      res.json(result);
    })
  );

  app.get(
    '/api/groups/:id',
    requireAuth,
    asyncHandler(async (req, res) => {
      const details = await groupService.getGroupDetails(req.params.id, req.userId!);
      res.json(details);
    })
  );

  // --- Траты ---
  app.get(
    '/api/groups/:id/expenses',
    requireAuth,
    asyncHandler(async (req, res) => {
      const details = await groupService.getGroupDetails(req.params.id, req.userId!);
      res.json(details.expenses);
    })
  );

  app.post(
    '/api/groups/:id/expenses',
    requireAuth,
    asyncHandler(async (req, res) => {
      const result = await expenseFacade.addExpense(req.params.id, req.userId!, req.body);
      res.status(201).json(result);
    })
  );

  app.delete(
    '/api/groups/:id/expenses/:expenseId',
    requireAuth,
    asyncHandler(async (req, res) => {
      const result = await expenseFacade.removeExpense(
        req.params.id,
        req.params.expenseId,
        req.userId!
      );
      res.json(result);
    })
  );

  // --- Балансы и долги ---
  app.get(
    '/api/groups/:id/balances',
    requireAuth,
    asyncHandler(async (req, res) => {
      const details = await groupService.getGroupDetails(req.params.id, req.userId!);
      const bal = balanceService.calculateBalances(details);
      res.json(Object.entries(bal).map(([user_id, balance]) => ({ user_id, balance })));
    })
  );

  app.get(
    '/api/groups/:id/debts',
    requireAuth,
    asyncHandler(async (req, res) => {
      const details = await groupService.getGroupDetails(req.params.id, req.userId!);
      res.json({
        pairwise: balanceService.calculatePairwiseDebts(details),
        minimized: balanceService.minimizeDebts(details),
      });
    })
  );

  // --- Платежи ---
  app.post(
    '/api/debts/pay-link',
    requireAuth,
    asyncHandler(async (req, res) => {
      const result = await balanceService.createSbpLink(req.userId!, req.body || {});
      res.json(result);
    })
  );

  app.post(
    '/api/payments',
    requireAuth,
    asyncHandler(async (req, res) => {
      const result = await balanceService.recordPayment(req.userId!, req.body || {});
      res.status(201).json(result);
    })
  );

  // --- Чеки ---
  app.post(
    '/api/receipts/fns',
    requireAuth,
    asyncHandler(async (req, res) => {
      const result = await integrationService.recognizeFnsReceipt(req.body?.qr_data);
      res.json(result);
    })
  );

  app.post(
    '/api/receipts/zhkh',
    requireAuth,
    asyncHandler(async (req, res) => {
      const result = await integrationService.recognizeZhkhReceipt(req.body?.qr_data);
      res.json(result);
    })
  );

  // --- Отчёты ---
  app.get(
    '/api/groups/:id/report',
    requireAuth,
    asyncHandler(async (req, res) => {
      const details = await groupService.getGroupDetails(req.params.id, req.userId!);
      const csv = reportService.generateCsv(details);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="group_${details.id}.csv"`);
      res.send(csv);
    })
  );

  // --- Обработчик ошибок ---
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof AppError) {
      res.status(err.statusCode).json({
        error: {
          code: err.code,
          message: err.message,
          details: err.details,
        },
      });
      return;
    }

    console.error(err);
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Внутренняя ошибка сервера',
      },
    });
  });

  return app;
}