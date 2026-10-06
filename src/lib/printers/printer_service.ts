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







// Mapeamento limpo para evitar erros de acentuação em fontes nativas de mini-impressoras POS
const ANIMAIS_BOBINA: Record<number, string> = {
  1: "Avestruz", 2: "Aguia",    3: "Burro",    4: "Borboleta", 5: "Cachorro",
  6: "Cabra",    7: "Carneiro", 8: "Camelo",   9: "Cobra",    10: "Coelho",
  11: "Cavalo",  12: "Elefante",13: "Galo",     14: "Gato",    15: "Jacare",
  16: "Leao",    17: "Macaco",  18: "Porco",    19: "Pavao",   20: "Peru",
  21: "Touro",   22: "Tigre",   23: "Urso",     24: "Veado",   25: "Vaca"
};

// Descobre o animal com base na dezena final do número sorteado (Regra oficial)
function obterBichoDoNumero(numeroText: string): string {
  const num = parseInt(numeroText.slice(-2));
  if (isNaN(num)) return "";
  if (num === 0) return "25 Vaca"; // Dezena 00 é Vaca
  const grupo = Math.ceil(num / 4);
  return `${grupo} ${ANIMAIS_BOBINA[grupo] || ""}`;
}
interface SorteioHorario {
  horario_nome: string; // Ex: "PTSP 10h", "PT 11h"
  numeros: string[];    // Array com os 7 números sorteados (Ex: ["6805", "3439", "0040", ...])
}

// FORMATADOR DE SINAL: Transforma a lista de sorteios no texto condensado para a Gertec/Sunmi
export function gerarLayoutResultadosBobina(
  dataSorteio: string, // Ex: "05/10/2026"
  listaSorteios: SorteioHorario[]
): string {
  const linhas: string[] = [];

  // Cabeçalho clássico centralizado da folha física
  linhas.push("      < DUQUE ***** >      ");
  linhas.push("    VOCE PODE CONFIAR!    ");
  linhas.push("--------------------------");
  linhas.push("        RESULTADO         ");
  linhas.push(`    Seg, ${dataSorteio}    `);
  linhas.push("--------------------------");

  // Varre cada horário empilhando os blocos de 1 a 7 prêmios
  listaSorteios.forEach((sorteio) => {
    // Centraliza o nome do horário (Ex: PTSP 10h)
    const espacosHorario = Math.max(0, Math.floor((26 - sorteio.horario_nome.length) / 2));
    linhas.push(" ".repeat(espacosHorario) + sorteio.horario_nome.toUpperCase());
    linhas.push("--------------------------");

    sorteio.numeros.forEach((num, index) => {
      const premioPrefixo = `${index + 1}. `; // Ex: "1. "
      
      // Regra visual da sua foto: do 1º ao 5º prêmio exibe o Bicho ao lado
      if (index < 5) {
        const bichoFormatado = obterBichoDoNumero(num); // Ex: "2 Aguia"
        // Alinha o número com espaçamento fixo na bobina de 58mm
        linhas.push(`${premioPrefixo}${num.padStart(4, "0")}  ${bichoFormatado}`);
      } else {
        // Do 6º ao 7º prêmio exibe apenas o número de forma limpa
        linhas.push(`${premioPrefixo}${num.padStart(3, "0")}`);
      }
    });

    linhas.push("--------------------------");
  });

  // Rodapé contábil com carimbo de impressão em tempo real
  const dataHoraAgora = new Date().toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit"
  });
  linhas.push(`IMPRESSO EM: ${dataHoraAgora}`);
  linhas.push("\n\n\n"); // Avanço de papel para o cambista cortar a bobina

  return linhas.join("\n");
}
