/**
 * Abstração de impressão térmica.
 *
 * Nenhuma regra de negócio vive aqui: o serviço apenas recebe um
 * documento já validado pelo backend e devolve o layout de papel
 * que o driver do fabricante produziria.
 *
 * Espelha `lib/printers/printer_service.dart` no app Flutter.
 */

export type SdkCode = "GERTEC10" | "SUNMI20" | "COMPROVANTE_PADRAO" | "NONE";

export type PrinterStatusCode = "READY" | "PAPER_LOW" | "NO_PAPER" | "OFFLINE" | "DISABLED";

export interface PrinterStatus {
  code: PrinterStatusCode;
  message: string;
}

export interface TicketDocument {
  ticketNumber: string;
  verificationCode: string;
  securityHash: string;
  drawCode: string;
  lotteryName: string;
  betSummary: string[];
  amount: number;
  issuedAt: string;
  retailerName: string;
  terminalCode: string;
  drawAt: string;
}

export interface ResultDocument {
  drawCode: string;
  lotteryName: string;
  lines: string[];
  resultHash: string;
  drawnAt: string;
}

/** Layout de papel devolvido pelo driver e renderizado na tela. */
export interface ReceiptLayout {
  sdkCode: SdkCode;
  driverName: string;
  /** Largura útil do papel em caracteres (58mm ~ 32, 80mm ~ 42). */
  widthChars: number;
  headerStyle: "banner" | "compact" | "plain";
  brandMark: string;
  density: "normal" | "bold";
  showQr: boolean;
  qrSize: number;
  dividerChar: string;
  lines: ReceiptLine[];
  footer: string[];
  paperCut: boolean;
}

export interface ReceiptLine {
  kind: "title" | "text" | "kv" | "divider" | "big" | "small";
  left?: string;
  right?: string;
  value?: string;
}

export abstract class PrinterService {
  abstract readonly sdkCode: SdkCode;
  abstract readonly driverName: string;

  protected initialized = false;

  async initialize(): Promise<void> {
    this.initialized = true;
  }

  async disconnect(): Promise<void> {
    this.initialized = false;
  }

  async getStatus(): Promise<PrinterStatus> {
    return this.initialized
      ? { code: "READY", message: "Impressora pronta" }
      : { code: "OFFLINE", message: "Driver não inicializado" };
  }

  abstract printTicket(doc: TicketDocument): Promise<ReceiptLayout>;
  abstract printResult(doc: ResultDocument): Promise<ReceiptLayout>;

  async printTest(): Promise<ReceiptLayout> {
    return this.printResult({
      drawCode: "TESTE",
      lotteryName: "Impressão de teste",
      lines: ["Driver: " + this.driverName, "Se você lê isto, o papel está alinhado."],
      resultHash: "0".repeat(16),
      drawnAt: new Date().toISOString(),
    });
  }
}

export function money(value: number): string {
  return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function shortHash(hash: string, size = 16): string {
  return hash?.slice(0, size).toUpperCase();
}
