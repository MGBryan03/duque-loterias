import 'printer_service.dart';
import 'generic_printer.dart';

/// Impressora DEMO para desenvolvimento/testes: não toca hardware.
///
/// Todo resultado é marcado `isDemo: true`, `physicallyPrinted: false` e o
/// cupom leva faixa "DEMO — SEM IMPRESSAO FISICA" no topo e no rodapé, para
/// ninguém confundir a pré-visualização com cupom válido. Só deve ser
/// selecionada com DEMO_MODE ligado (ver printer_factory.dart).
class MockPrinterService implements PrinterService {
  MockPrinterService({PrinterStatus initialStatus = PrinterStatus.ready})
      : _status = initialStatus;

  static const String demoBanner = '*** DEMO - SEM IMPRESSAO FISICA ***';

  final GenericPrinterService _delegate =
      GenericPrinterService(sdkCode: 'MOCK', columns: 32);

  /// Histórico apenas para inspeção em teste/demo.
  final List<ReceiptLayout> printed = [];
  PrinterStatus _status;

  @override
  String get sdkCode => 'MOCK';

  @override
  bool get isDemo => true;

  @override
  Future<void> initialize() => _delegate.initialize();

  @override
  Future<PrinterStatus> status() async => _status;

  void setStatus(PrinterStatus status) => _status = status;

  ReceiptLayout _withDemoBanner(ReceiptLayout layout) {
    return ReceiptLayout(
      sdkCode: layout.sdkCode,
      columns: layout.columns,
      lines: [demoBanner, ...layout.lines, demoBanner],
      qrPayload: layout.qrPayload,
    );
  }

  @override
  Future<PrintResult> printTicket(ReceiptTicket ticket) async {
    final layout = _withDemoBanner(_delegate.buildTicketLayout(ticket));
    printed.add(layout);
    return PrintResult(layout: layout, physicallyPrinted: false, isDemo: true);
  }

  @override
  Future<PrintResult> printTest() async {
    final layout = _withDemoBanner(_delegate.buildTestLayout());
    printed.add(layout);
    return PrintResult(layout: layout, physicallyPrinted: false, isDemo: true);
  }

  @override
  Future<void> dispose() => _delegate.dispose();
}
