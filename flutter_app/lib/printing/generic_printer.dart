import 'printer_service.dart';

/// Implementação genérica ESC/POS. Serve como base para os drivers de cada
/// fabricante, que apenas ajustam largura, cabeçalho e densidade.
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
  Future<void> initialize() async => _initialized = true;

  @override
  Future<PrinterStatus> status() async =>
      _initialized ? PrinterStatus.ready : PrinterStatus.unknown;

  String _center(String text) {
    if (text.length >= columns) return text.substring(0, columns);
    final pad = (columns - text.length) ~/ 2;
    return ' ' * pad + text;
  }

  String _row(String left, String right) {
    final space = columns - left.length - right.length;
    return space > 0 ? '$left${' ' * space}$right' : '$left $right';
  }

  @override
  Future<ReceiptLayout> printTicket(ReceiptTicket t) async {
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
      _center(t.securityHash.substring(0, 16)),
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

  @override
  Future<ReceiptLayout> printTest() async => ReceiptLayout(
        sdkCode: sdkCode,
        columns: columns,
        lines: [
          ..._testHeader(),
          divider * columns,
          _center('IMPRESSAO DE TESTE'),
          _center('SDK $sdkCode'),
          divider * columns,
        ],
        qrPayload: 'test:$sdkCode',
      );

  List<String> _testHeader() => header.map(_center).toList();

  @override
  Future<void> dispose() async => _initialized = false;
}
