
import { ReceiptItem } from '../../types';
import { FnsReceiptParser } from './FnsReceiptParser';
import { ZhkhReceiptParser } from './ZhkhReceiptParser';
import { SbpPaymentLinkGenerator } from './SbpPaymentLinkGenerator';

export interface IIntegrations {
  recognizeFnsReceipt(qrData: string): Promise<{ items: ReceiptItem[] }>;
  recognizeZhkhReceipt(qrData: string): Promise<{ items: ReceiptItem[] }>;
  generateSbpPayment(
    payeeName: string,
    payeePhone: string,
    amount: number
  ): Promise<{ sbp_link: string; qr_code: string }>;
}

export class IntegrationService implements IIntegrations {
  constructor(
    private readonly fnsParser: FnsReceiptParser,
    private readonly zhkhParser: ZhkhReceiptParser,
    private readonly sbpGenerator: SbpPaymentLinkGenerator
  ) {}

  async recognizeFnsReceipt(qrData: string) {
    const items = await this.fnsParser.parse(qrData);
    return { items };
  }

  async recognizeZhkhReceipt(qrData: string) {
    const items = await this.zhkhParser.parse(qrData);
    return { items };
  }

  async generateSbpPayment(
    payeeName: string,
    payeePhone: string,
    amount: number
  ) {
    return this.sbpGenerator.generate(payeeName, payeePhone, amount);
  }
}
