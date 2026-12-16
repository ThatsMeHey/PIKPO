
import { AppError } from '../../errors';
import { ReceiptItem } from '../../types';
import { BaseReceiptParser } from './BaseReceiptParser';

export class ZhkhReceiptParser extends BaseReceiptParser {
  protected readonly emptyMessage = 'Пустые данные QR-кода квитанции ЖКХ';
  protected readonly outageMessage = 'Портал ГИС ЖКХ временно недоступен';
  protected readonly missingItemsMessage = 'В квитанции ЖКХ отсутствует список услуг items';
  protected readonly invalidItemMessage = (idx: number) =>
    `Некорректная услуга №${idx} в квитанции ЖКХ`;
  protected readonly invalidJsonMessage = 'Некорректный JSON-формат квитанции ЖКХ';
  protected readonly invalidFormatMessage = 'Нераспознанный формат QR-кода ЖКХ';

  protected parseSpecificFormat(qrData: string): ReceiptItem[] | null {
    if (!qrData.startsWith('ST00012|')) {
      return null;
    }

    const fields = Object.fromEntries(
      qrData
        .slice(8)
        .split('|')
        .map((pair) => {
          const idx = pair.indexOf('=');
          return idx > 0
            ? [pair.slice(0, idx), pair.slice(idx + 1)]
            : [pair, ''];
        })
    );

    const sumKop = parseInt(fields.Sum || '0', 10);
    const purpose = fields.Purpose || 'Коммунальные услуги по ЕПД';

    if (sumKop <= 0) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        'Сумма в квитанции ГОСТ Р 56042-2014 некорректна'
      );
    }

    return [{ name: purpose, total: Math.round(sumKop) / 100 }];
  }
}
