import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { IRepository } from '../../dal/IRepository';
import { AppError } from '../../errors';
import { UserDTO } from '../../types';

export interface IAuth {
  loginWithVk(code: string, name?: string, phone?: string): Promise<{ access_token: string; user: UserDTO }>;
  registerWithPhone(phone: string, name: string): Promise<{ access_token: string; user: UserDTO }>;
  loginWithPhone(phone: string): Promise<{ access_token: string; user: UserDTO }>;
  verifyToken(token: string): { userId: string };
}

export class AuthService implements IAuth {
  private readonly privateKey: string;
  private readonly publicKey: string;

  constructor(private readonly repo: IRepository) {
    const priv = process.env.JWT_PRIVATE_KEY;
    const pub = process.env.JWT_PUBLIC_KEY;

    if (priv && pub) {
      this.privateKey = priv.replace(/\\n/g, '\n');
      this.publicKey = pub.replace(/\\n/g, '\n');
    } else if (process.env.NODE_ENV === 'production') {
      throw new Error('JWT_PRIVATE_KEY и JWT_PUBLIC_KEY обязательны в production');
    } else {
      const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', {
        modulusLength: 2048,
        publicKeyEncoding: { type: 'spki', format: 'pem' },
        privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
      });
      this.privateKey = privateKey;
      this.publicKey = publicKey;
      console.warn(
        '[auth] Используются эфемерные RSA-ключи (dev). ' +
        'Задайте JWT_PRIVATE_KEY/JWT_PUBLIC_KEY — иначе после рестарта все токены инвалидны.'
      );
    }
  }

  private generateToken(userId: string) {
    return jwt.sign({ sub: userId }, this.privateKey, {
      algorithm: 'RS256',
      expiresIn: '24h',
    });
  }

  // Приводит номер к единому формату: только цифры, начинает с 7
  private normalizePhone(phone: string): string {
    let digits = (phone || '').replace(/\D/g, '');
    if (digits.length === 11 && digits.startsWith('8')) {
      digits = '7' + digits.slice(1);
    } else if (digits.length === 10) {
      digits = '7' + digits;
    }
    return digits;
  }

  async loginWithVk(code: string, name?: string, phone?: string) {
    if (!code || !code.trim()) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Отсутствует код авторизации VK ID');
    }
    
    const vkId = `vk_${code}`;
    const existing = await this.repo.findUserByVkId(vkId);
    
    if (existing) {
      const access_token = this.generateToken(existing.id);
      return { access_token, user: existing };
    }

    const finalName = (name || '').trim() || 'Пользователь ВК';
    const finalPhone = phone ? this.normalizePhone(phone) : '+79990000000';
    
    const user = await this.repo.findOrCreateUserByVk(vkId, finalName, finalPhone);
    const access_token = this.generateToken(user.id);
    return { access_token, user };
  }

  async registerWithPhone(phone: string, name: string) {
    const cleanPhone = this.normalizePhone(phone);
    if (cleanPhone.length < 10) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Введите корректный номер телефона');
    }
    
    const cleanName = (name || '').trim();
    if (!cleanName) throw new AppError(400, 'VALIDATION_ERROR', 'Введите имя');

    const vkId = `phone_${cleanPhone}`;
    
    const existing = await this.repo.findUserByVkId(vkId);
    if (existing) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Пользователь с таким номером уже зарегистрирован. Войдите.');
    }

    const user = await this.repo.findOrCreateUserByVk(vkId, cleanName, `+${cleanPhone}`);
    const access_token = this.generateToken(user.id);
    return { access_token, user };
  }

  async loginWithPhone(phone: string) {
    const cleanPhone = this.normalizePhone(phone);
    if (cleanPhone.length < 10) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Введите корректный номер телефона');
    }
    
    const vkId = `phone_${cleanPhone}`;
    const user = await this.repo.findUserByVkId(vkId);
    
    if (!user) {
      throw new AppError(404, 'USER_NOT_FOUND', 'Пользователь с таким номером не найден. Пожалуйста, зарегистрируйтесь.');
    }

    const access_token = this.generateToken(user.id);
    return { access_token, user };
  }

  verifyToken(token: string): { userId: string } {
    try {
      const payload = jwt.verify(token, this.publicKey, { algorithms: ['RS256'] }) as jwt.JwtPayload;
      if (!payload || typeof payload.sub !== 'string') {
        throw new AppError(401, 'AUTH_REQUIRED', 'Некорректный токен сессии');
      }
      return { userId: payload.sub };
    } catch {
      throw new AppError(401, 'AUTH_REQUIRED', 'Требуется авторизация (JWT недействителен или истёк)');
    }
  }
}