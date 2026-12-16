
import { AppError } from '../../errors';
import { ReceiptItem } from '../../types';
import { BaseReceiptParser } from './BaseReceiptParser';

export class FnsReceiptParser extends BaseReceiptParser {
  protected readonly emptyMessage = 'Пустые данные QR-кода чека ФНС';
  protected readonly outageMessage = 'Сервис проверки чеков ФНС временно недоступен';
  protected readonly missingItemsMessage = 'В JSON чека ФНС отсутствует массив items';
  protected readonly invalidItemMessage = (idx: number) =>
    `Некорректная позиция №${idx} в чеке ФНС`;
  protected readonly invalidJsonMessage = 'Некорректный JSON-формат QR-кода ФНС';
  protected readonly invalidFormatMessage = 'Нераспознанный формат QR-кода ФНС';

  protected parseSpecificFormat(qrData: string): ReceiptItem[] | null {
    const params = new URLSearchParams(qrData);
    const sumRaw = params.get('s');
    const fn = params.get('fn');

    if (sumRaw && fn) {
      const total = Math.round((parseFloat(sumRaw) || 0) * 100) / 100;

      if (total <= 0) {
        throw new AppError(
          400,
          'VALIDATION_ERROR',
          'Сумма в фискальном QR-коде должна быть больше 0'
        );
      }

      return [{ name: `Чек ФНС (ФН ${fn})`, total }];
    }

    return null;
  }
}
