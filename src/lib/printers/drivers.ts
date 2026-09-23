import {
  PrinterService,
  money,
  shortHash,
  type ReceiptLayout,
  type ReceiptLine,
  type ResultDocument,
  type SdkCode,
  type TicketDocument,
  type PrinterStatus,
} from "./printer_service";

function baseTicketLines(doc: TicketDocument): ReceiptLine[] {
  const lines: ReceiptLine[] = [
    { kind: "text", value: doc.retailerName },
    { kind: "text", value: `Terminal ${doc.terminalCode}` },
    { kind: "divider" },
    { kind: "kv", left: "Concurso", right: doc.drawCode },
    { kind: "kv", left: "Modalidade", right: doc.lotteryName },
    { kind: "kv", left: "Sorteio", right: doc.drawAt },
    { kind: "divider" },
  ];
  doc.betSummary.forEach((b) => lines.push({ kind: "big", value: b }));
  lines.push(
    { kind: "divider" },
    { kind: "kv", left: "Valor", right: money(doc.amount) },
    { kind: "kv", left: "Emitido", right: doc.issuedAt },
    { kind: "kv", left: "Bilhete", right: doc.ticketNumber },
    { kind: "kv", left: "Verificação", right: doc.verificationCode },
    { kind: "small", value: `SHA-256 ${shortHash(doc.securityHash, 32)}` },
  );
  return lines;
}

/** Comprovante padrão — 58mm, layout sóbrio, sem recursos de fabricante. */
export class DefaultPrinterService extends PrinterService {
  readonly sdkCode: SdkCode = "COMPROVANTE_PADRAO";
  readonly driverName = "Comprovante Padrão (58mm)";

  async printTicket(doc: TicketDocument): Promise<ReceiptLayout> {
    return {
      sdkCode: this.sdkCode,
      driverName: this.driverName,
      widthChars: 32,
      headerStyle: "plain",
      brandMark: "COMPROVANTE DE APOSTA",
      density: "normal",
      showQr: true,
      qrSize: 120,
      dividerChar: "-",
      lines: baseTicketLines(doc),
      footer: ["Confira os dados antes de sair do caixa.", "Documento não fiscal."],
      paperCut: false,
    };
  }

  async printResult(doc: ResultDocument): Promise<ReceiptLayout> {
    return {
      sdkCode: this.sdkCode,
      driverName: this.driverName,
      widthChars: 32,
      headerStyle: "plain",
      brandMark: "RESULTADO",
      density: "normal",
      showQr: false,
      qrSize: 0,
      dividerChar: "-",
      lines: [
        { kind: "kv", left: "Concurso", right: doc.drawCode },
        { kind: "kv", left: "Modalidade", right: doc.lotteryName },
        { kind: "divider" },
        ...doc.lines.map((l): ReceiptLine => ({ kind: "text", value: l })),
        { kind: "small", value: `Hash ${shortHash(doc.resultHash, 24)}` },
      ],
      footer: ["Documento não fiscal."],
      paperCut: false,
    };
  }
}

/** Gertec — 58mm, cabeçalho em faixa, fonte reforçada, guilhotina ausente. */
export class GertecPrinterService extends PrinterService {
  readonly sdkCode: SdkCode = "GERTEC10";
  readonly driverName = "Gertec GPOS (SDK GERTEC10)";

  override async getStatus(): Promise<PrinterStatus> {
    const base = await super.getStatus();
    return base.code === "READY" ? { code: "READY", message: "Gertec: cabeçote pronto" } : base;
  }

  async printTicket(doc: TicketDocument): Promise<ReceiptLayout> {
    return {
      sdkCode: this.sdkCode,
      driverName: this.driverName,
      widthChars: 32,
      headerStyle: "banner",
      brandMark: "GERTEC • BILHETE OFICIAL",
      density: "bold",
      showQr: true,
      qrSize: 132,
      dividerChar: "=",
      lines: baseTicketLines(doc),
      footer: ["Via do apostador", "Gertec thermal 203dpi"],
      paperCut: false,
    };
  }

  async printResult(doc: ResultDocument): Promise<ReceiptLayout> {
    return {
      sdkCode: this.sdkCode,
      driverName: this.driverName,
      widthChars: 32,
      headerStyle: "banner",
      brandMark: "GERTEC • RESULTADO",
      density: "bold",
      showQr: false,
      qrSize: 0,
      dividerChar: "=",
      lines: [
        { kind: "kv", left: "Concurso", right: doc.drawCode },
        { kind: "divider" },
        ...doc.lines.map((l): ReceiptLine => ({ kind: "big", value: l })),
        { kind: "small", value: `Hash ${shortHash(doc.resultHash, 24)}` },
      ],
      footer: ["Gertec thermal 203dpi"],
      paperCut: false,
    };
  }
}

/** Sunmi — 80mm, QR grande, corte automático de papel. */
export class SunmiPrinterService extends PrinterService {
  readonly sdkCode: SdkCode = "SUNMI20";
  readonly driverName = "Sunmi InnerPrinter (SDK SUNMI20)";

  async printTicket(doc: TicketDocument): Promise<ReceiptLayout> {
    return {
      sdkCode: this.sdkCode,
      driverName: this.driverName,
      widthChars: 42,
      headerStyle: "compact",
      brandMark: "SUNMI",
      density: "normal",
      showQr: true,
      qrSize: 164,
      dividerChar: "·",
      lines: baseTicketLines(doc),
      footer: ["Aponte a câmera para o QR e confira o bilhete.", "Corte automático"],
      paperCut: true,
    };
  }

  async printResult(doc: ResultDocument): Promise<ReceiptLayout> {
    return {
      sdkCode: this.sdkCode,
      driverName: this.driverName,
      widthChars: 42,
      headerStyle: "compact",
      brandMark: "SUNMI",
      density: "normal",
      showQr: false,
      qrSize: 0,
      dividerChar: "·",
      lines: [
        { kind: "kv", left: "Concurso", right: doc.drawCode },
        { kind: "divider" },
        ...doc.lines.map((l): ReceiptLine => ({ kind: "text", value: l })),
        { kind: "small", value: `Hash ${shortHash(doc.resultHash, 24)}` },
      ],
      footer: ["Corte automático"],
      paperCut: true,
    };
  }
}

/** Sem SDK configurado — operação segue, apenas sem impressão física. */
export class NullPrinterService extends PrinterService {
  readonly sdkCode: SdkCode = "NONE";
  readonly driverName = "Sem impressora configurada";

  override async getStatus(): Promise<PrinterStatus> {
    return { code: "DISABLED", message: "Nenhum SDK ativo — bilhete apenas em tela" };
  }

  async printTicket(doc: TicketDocument): Promise<ReceiptLayout> {
    return {
      sdkCode: this.sdkCode,
      driverName: this.driverName,
      widthChars: 32,
      headerStyle: "plain",
      brandMark: "SEM IMPRESSÃO FÍSICA",
      density: "normal",
      showQr: true,
      qrSize: 120,
      dividerChar: "-",
      lines: [
        { kind: "text", value: "Nenhum SDK de impressora ativo." },
        { kind: "kv", left: "Bilhete", right: doc.ticketNumber },
        { kind: "kv", left: "Verificação", right: doc.verificationCode },
      ],
      footer: ["Apresente o QR ao apostador."],
      paperCut: false,
    };
  }

  async printResult(doc: ResultDocument): Promise<ReceiptLayout> {
    return {
      sdkCode: this.sdkCode,
      driverName: this.driverName,
      widthChars: 32,
      headerStyle: "plain",
      brandMark: "SEM IMPRESSÃO FÍSICA",
      density: "normal",
      showQr: false,
      qrSize: 0,
      dividerChar: "-",
      lines: [{ kind: "text", value: doc.drawCode }],
      footer: [],
      paperCut: false,
    };
  }
}
