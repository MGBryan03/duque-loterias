import 'printer_service.dart';
import 'mock_printer.dart';
import 'generic_printer.dart';
import 'native_channel.dart';

/// Seleciona o driver a partir do código de ativação do SDK definido para o
/// terminal no backend.
class PrinterFactory {
  static PrinterService create(String sdkCode) {
    switch (sdkCode.toUpperCase()) {
      case 'GERTEC10':
        return NativePrinterService(
          sdkCode: 'GERTEC10',
          columns: 32,
          header: const ['GERTEC', 'SORTEIOS CORE'],
          divider: '=',
        );
      case 'SUNMI20':
        return NativePrinterService(
          sdkCode: 'SUNMI20',
          columns: 40,
          header: const ['SUNMI', 'SORTEIOS CORE', 'COMPROVANTE DE APOSTA'],
        );
      case 'MOCK':
        return MockPrinterService();
      default:
        return GenericPrinterService();
    }
  }

  static const List<String> supported = ['COMPROVANTE_PADRAO', 'GERTEC10', 'SUNMI20', 'MOCK'];
}
