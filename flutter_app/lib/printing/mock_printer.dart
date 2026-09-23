import 'printer_service.dart';
import 'generic_printer.dart';

/// Mock usado em desenvolvimento e testes: não toca hardware e guarda o
/// histórico dos cupons emitidos para inspeção.
class MockPrinterService implements PrinterService {
  MockPrinterService({PrinterStatus initialStatus = PrinterStatus.ready})
      : _status = initialStatus;

  final GenericPrinterService _delegate =
      GenericPrinterService(sdkCode: 'MOCK', columns: 32);
  final List<ReceiptLayout> printed = [];
  PrinterStatus _status;

  @override
  String get sdkCode => 'MOCK';

  @override
  Future<void> initialize() => _delegate.initialize();

  @override
  Future<PrinterStatus> status() async => _status;

  void setStatus(PrinterStatus status) => _status = status;

  @override
  Future<ReceiptLayout> printTicket(ReceiptTicket ticket) async {
    final layout = await _delegate.printTicket(ticket);
    printed.add(layout);
    return layout;
  }

  @override
  Future<ReceiptLayout> printTest() async {
    final layout = await _delegate.printTest();
    printed.add(layout);
    return layout;
  }

  @override
  Future<void> dispose() => _delegate.dispose();
}
