
import { AppError } from '../../errors';
import { ReceiptItem } from '../../types';

interface RawReceiptItem {
  name?: unknown;
  total?: unknown;
}

export abstract class BaseReceiptParser {
  protected abstract readonly emptyMessage: string;
  protected abstract readonly outageMessage: string;
  protected abstract readonly missingItemsMessage: string;
  protected abstract readonly invalidItemMessage: (index: number) => string;
  protected abstract readonly invalidJsonMessage: string;
  protected abstract readonly invalidFormatMessage: string;

  async parse(qrData: string): Promise<ReceiptItem[]> {
    const trimmed = (qrData || '').trim();

    if (!trimmed) {
      throw new AppError(400, 'VALIDATION_ERROR', this.emptyMessage);
    }

    if (trimmed === 'SIMULATE_OUTAGE') {
      throw new AppError(503, 'INTEGRATION_UNAVAILABLE', this.outageMessage);
    }

    if (trimmed.startsWith('{')) {
      return this.parseJson(trimmed);
    }

    const result = this.parseSpecificFormat(trimmed);

    if (result !== null) {
      return result;
    }

    throw new AppError(400, 'VALIDATION_ERROR', this.invalidFormatMessage);
  }

  private parseJson(qrData: string): ReceiptItem[] {
    try {
      const parsed: unknown = JSON.parse(qrData);

      if (
        typeof parsed !== 'object' ||
        parsed === null ||
        !('items' in parsed) ||
        !Array.isArray(parsed.items) ||
        !parsed.items.length
      ) {
        throw new AppError(400, 'VALIDATION_ERROR', this.missingItemsMessage);
      }

      return parsed.items.map((it: RawReceiptItem, idx: number) => {
        const total = Math.round((Number(it.total) || 0) * 100) / 100;

        if (!it.name || !(total > 0)) {
          throw new AppError(
            400,
            'VALIDATION_ERROR',
            this.invalidItemMessage(idx + 1)
          );
        }

        return { name: String(it.name), total };
      });
    } catch (e) {
      if (e instanceof AppError) throw e;

      throw new AppError(400, 'VALIDATION_ERROR', this.invalidJsonMessage);
    }
  }

  protected abstract parseSpecificFormat(qrData: string): ReceiptItem[] | null;
}
