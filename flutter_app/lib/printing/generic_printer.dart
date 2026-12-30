import 'printer_service.dart';

/// Monta o layout ESC/POS em memória. NÃO toca hardware: serve de base para
/// os drivers de fabricante e de pré-visualização em tela. Por isso todo
/// resultado sai com `physicallyPrinted: false` — quem imprime de verdade é
/// o driver nativo (ver native_channel.dart).
class GenericPrinterService implements PrinterService {
  GenericPrinterService({
    this.sdkCode = 'COMPROVANTE_PADRAO',
    this.columns = 32,
    this.header = const ['SORTEIOS CORE', 'COMPROVANTE DE APOSTA'],
    this.divider = '-',
  });

  @override
  final String sdkCode;
  final int columns;
  final List<String> header;
  final String divider;

  bool _initialized = false;

  @override
  bool get isDemo => false;

  @override
  Future<void> initialize() async => _initialized = true;

  /// Sem hardware por trás, o estado físico é desconhecido — nunca "ready".
  @override
  Future<PrinterStatus> status() async => PrinterStatus.unknown;

  String _center(String text) {
    if (text.length >= columns) return text.substring(0, columns);
    final pad = (columns - text.length) ~/ 2;
    return ' ' * pad + text;
  }

  String _row(String left, String right) {
    final space = columns - left.length - right.length;
    return space > 0 ? '$left${' ' * space}$right' : '$left $right';
  }

  ReceiptLayout buildTicketLayout(ReceiptTicket t) {
    final hash = t.securityHash.length >= 16
        ? t.securityHash.substring(0, 16)
        : t.securityHash;
    final lines = <String>[
      ...header.map(_center),
      divider * columns,
      _row('Bilhete', t.ticketNumber),
      _row('Concurso', t.drawCode),
      _row('Terminal', t.terminalCode),
      _row('Revenda', t.retailerName),
      divider * columns,
      t.lotteryName,
      ...t.betSummary,
      divider * columns,
      _row('Valor', 'R\$ ${t.amount.toStringAsFixed(2)}'),
      _row('Emissao', t.issuedAt.toIso8601String()),
      divider * columns,
      _center('CODIGO DE VERIFICACAO'),
      _center(t.verificationCode),
      _center(hash),
      divider * columns,
      _center('Consulte a autenticidade'),
      _center('pelo QR Code'),
    ];

    return ReceiptLayout(
      sdkCode: sdkCode,
      columns: columns,
      lines: lines,
      qrPayload: 'verify:${t.verificationCode}',
    );
  }

  ReceiptLayout buildTestLayout() => ReceiptLayout(
        sdkCode: sdkCode,
        columns: columns,
        lines: [
          ...header.map(_center),
          divider * columns,
          _center('IMPRESSAO DE TESTE'),
          _center('SDK $sdkCode'),
          divider * columns,
        ],
        qrPayload: 'test:$sdkCode',
      );

  @override
  Future<PrintResult> printTicket(ReceiptTicket ticket) async {
    if (!_initialized) await initialize();
    return PrintResult(
      layout: buildTicketLayout(ticket),
      physicallyPrinted: false,
      isDemo: false,
    );
  }

  @override
  Future<PrintResult> printTest() async {
    if (!_initialized) await initialize();
    return PrintResult(
      layout: buildTestLayout(),
      physicallyPrinted: false,
      isDemo: false,
    );
  }

  @override
  Future<void> dispose() async => _initialized = false;
}
