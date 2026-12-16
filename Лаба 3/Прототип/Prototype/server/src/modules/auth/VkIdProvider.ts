import crypto from 'crypto';

export interface VkIdProfile {
  externalId: string;
  defaultName: string;
  defaultPhone?: string;
}

export interface IVkIdProvider {
  exchangeCode(code: string): Promise<VkIdProfile>;
}

/**
 * Мок VK ID для dev/staging.
 * Инвариант: один и тот же code → один и тот же юзер,
 * разные code → разные юзеры. Имя на идентичность НЕ влияет.
 */
export class MockVkIdProvider implements IVkIdProvider {
  async exchangeCode(code: string): Promise<VkIdProfile> {
    const trimmed = (code || '').trim();
    if (!trimmed) throw new Error('Empty VK code');
    const hash = crypto.createHash('sha256').update(trimmed).digest('hex').slice(0, 16);
    return {
      externalId: `mock_vk_${hash}`,
      defaultName: `Пользователь ${hash.slice(0, 6)}`,
    };
  }
}

/**
 * Реальный VK ID (OAuth 2.0).
 * Включается, если заданы VK_CLIENT_ID, VK_CLIENT_SECRET, VK_REDIRECT_URI.
 */
export class RealVkIdProvider implements IVkIdProvider {
  constructor(
    private readonly clientId: string,
    private readonly clientSecret: string,
    private readonly redirectUri: string,
  ) {}

  async exchangeCode(code: string): Promise<VkIdProfile> {
    const body = new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      client_id: this.clientId,
      client_secret: this.clientSecret,
      redirect_uri: this.redirectUri,
    });

    const tokenRes = await fetch('https://id.vk.com/oauth2/auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    });
    if (!tokenRes.ok) throw new Error(`VK ID token exchange failed: ${tokenRes.status}`);

    const token = (await tokenRes.json()) as { access_token: string; user_id?: number };

    const userRes = await fetch(
      `https://id.vk.com/oauth2/user_info?access_token=${encodeURIComponent(token.access_token)}&client_id=${encodeURIComponent(this.clientId)}`,
    );
    if (!userRes.ok) throw new Error(`VK ID user_info failed: ${userRes.status}`);
    const user = (await userRes.json()) as {
      user?: { user_id?: string; first_name?: string; last_name?: string; phone?: string };
    };
    const u = user.user ?? {};
    const externalId = String(token.user_id ?? u.user_id ?? '');
    if (!externalId) throw new Error('VK ID did not return user_id');

    const name =
      [u.first_name, u.last_name].filter(Boolean).join(' ').trim() || `VK ${externalId}`;
    return { externalId: `vk_${externalId}`, defaultName: name, defaultPhone: u.phone };
  }
}

export function createVkIdProvider(): IVkIdProvider {
  const clientId = process.env.VK_CLIENT_ID;
  const clientSecret = process.env.VK_CLIENT_SECRET;
  const redirectUri = process.env.VK_REDIRECT_URI;
  if (clientId && clientSecret && redirectUri) {
    return new RealVkIdProvider(clientId, clientSecret, redirectUri);
  }
  console.warn(
    '[auth] VK_CLIENT_ID/SECRET/REDIRECT_URI не заданы — используется MockVkIdProvider',
  );
  return new MockVkIdProvider();
}