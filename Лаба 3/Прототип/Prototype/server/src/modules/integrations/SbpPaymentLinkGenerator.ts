
import crypto from 'crypto';
import { AppError } from '../../errors';

export class SbpPaymentLinkGenerator {
  async generate(
    payeeName: string,
    payeePhone: string,
    amount: number
  ): Promise<{ sbp_link: string; qr_code: string }> {
    if (!(amount > 0)) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Сумма перевода СБП должна быть больше 0');
    }

    const token = crypto.randomBytes(6).toString('hex').toUpperCase();
    const recipient = encodeURIComponent(payeePhone || payeeName);

    const sbp_link = `https://qr.nspk.ru/AS1${token}?sum=${amount.toFixed(2)}&cur=RUB&payee=${recipient}`;
    const qr_code = `SBP_QR:${sbp_link}`;

    return { sbp_link, qr_code };
  }
}
