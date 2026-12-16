import { Request, Response, NextFunction } from 'express';
import { IAuth } from '../modules/auth/AuthService';
import { AppError } from '../errors';

export interface AuthenticatedRequest extends Request {
  userId?: string;
}

export function createAuthMiddleware(authService: IAuth) {
  return (req: AuthenticatedRequest, _res: Response, next: NextFunction) => {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
      return next(new AppError(401, 'AUTH_REQUIRED', 'Отсутствует заголовок Authorization'));
    }
    const token = header.slice(7).trim();
    try {
      const { userId } = authService.verifyToken(token);
      req.userId = userId;
      next();
    } catch (err) {
      next(err);
    }
  };
}