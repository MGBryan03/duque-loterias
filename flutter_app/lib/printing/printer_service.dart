/// Contrato de impressão do terminal POS.
///
/// A implementação concreta é escolhida pelo código de ativação do SDK
/// configurado para o terminal no backend.
///
/// Regra central: só [PrintResult.physicallyPrinted] `true` significa cupom
/// físico impresso. Mock/demo e layout genérico retornam `false` e a tela
/// precisa dizer isso ao operador — nunca apresentar pré-visualização ou
/// demo como impressão real.
library;

enum PrinterStatus { ready, outOfPaper, overheated, error, unknown }

class PrinterException implements Exception {
  PrinterException(this.message);

  final String message;

  @override
  String toString() => message;
}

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

/// Representação do cupom já paginado (pré-visualização em tela e/ou linhas
/// enviadas ao driver físico).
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

/// Resultado de uma tentativa de impressão.
class PrintResult {
  const PrintResult({
    required this.layout,
    required this.physicallyPrinted,
    required this.isDemo,
  });

  final ReceiptLayout layout;

  /// `true` somente quando o driver físico confirmou a impressão.
  final bool physicallyPrinted;

  /// `true` quando veio da impressora mock/demo (nenhum hardware tocado).
  final bool isDemo;
}

abstract class PrinterService {
  String get sdkCode;

  /// `true` para mock/demo: a tela deve exibir o aviso de demo.
  bool get isDemo;

  Future<void> initialize();

  Future<PrinterStatus> status();

  /// Imprime ou lança [PrinterException]. Nunca retorna sucesso físico sem
  /// confirmação do hardware/driver nativo.
  Future<PrintResult> printTicket(ReceiptTicket ticket);

  Future<PrintResult> printTest();

  Future<void> dispose();
}
