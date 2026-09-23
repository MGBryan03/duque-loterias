/// Contrato de impressão do terminal POS.
///
/// A implementação concreta é escolhida pelo código de ativação do SDK
/// configurado para o terminal no backend.
library;

enum PrinterStatus { ready, outOfPaper, overheated, error, unknown }

class ReceiptTicket {
  const ReceiptTicket({
    required this.ticketNumber,
    required this.verificationCode,
    required this.securityHash,
    required this.drawCode,
    required this.lotteryName,
    required this.betSummary,
    required this.amount,
    required this.issuedAt,
    required this.retailerName,
    required this.terminalCode,
  });

  final String ticketNumber;
  final String verificationCode;
  final String securityHash;
  final String drawCode;
  final String lotteryName;
  final List<String> betSummary;
  final double amount;
  final DateTime issuedAt;
  final String retailerName;
  final String terminalCode;
}

/// Representação do cupom já paginado, usada tanto pela impressora física
/// quanto pela pré-visualização em tela.
class ReceiptLayout {
  const ReceiptLayout({
    required this.sdkCode,
    required this.columns,
    required this.lines,
    required this.qrPayload,
  });

  final String sdkCode;
  final int columns;
  final List<String> lines;
  final String qrPayload;
}

abstract class PrinterService {
  String get sdkCode;

  Future<void> initialize();

  Future<PrinterStatus> status();

  Future<ReceiptLayout> printTicket(ReceiptTicket ticket);

  Future<ReceiptLayout> printTest();

  Future<void> dispose();
}
