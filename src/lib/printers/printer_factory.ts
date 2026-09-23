import { PrinterService, type SdkCode } from "./printer_service";
import {
  DefaultPrinterService,
  GertecPrinterService,
  NullPrinterService,
  SunmiPrinterService,
} from "./drivers";

/**
 * Factory de drivers de impressão.
 * O código de ativação é configuração/licenciamento interno, não segredo.
 */
export class PrinterFactory {
  static create(sdkCode: string | null | undefined): PrinterService {
    switch ((sdkCode ?? "NONE").toUpperCase() as SdkCode) {
      case "GERTEC10":
        return new GertecPrinterService();
      case "SUNMI20":
        return new SunmiPrinterService();
      case "COMPROVANTE_PADRAO":
        return new DefaultPrinterService();
      default:
        return new NullPrinterService();
    }
  }

  static readonly supported: { code: SdkCode; label: string; description: string }[] = [
    {
      code: "GERTEC10",
      label: "GERTEC10",
      description: "Gertec GPOS — bobina 58mm, cabeçalho em faixa, impressão reforçada",
    },
    {
      code: "SUNMI20",
      label: "SUNMI20",
      description: "Sunmi InnerPrinter — bobina 80mm, QR ampliado, corte automático",
    },
    {
      code: "COMPROVANTE_PADRAO",
      label: "COMPROVANTE_PADRAO",
      description: "Comprovante genérico 58mm, compatível com a maioria das impressoras",
    },
    {
      code: "NONE",
      label: "NONE",
      description: "Sem impressão física — bilhete exibido apenas em tela",
    },
  ];
}
