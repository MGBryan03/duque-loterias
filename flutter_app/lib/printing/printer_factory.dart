import 'printer_service.dart';
import 'mock_printer.dart';
import 'generic_printer.dart';
import 'native_channel.dart';

/// Seleciona o driver a partir do código de ativação do SDK definido para o
/// terminal no backend.
///
/// Fail closed: código desconhecido não vira "layout genérico" silencioso —
/// retorna impressora indisponível que falha com mensagem clara. O MOCK só
/// existe com [allowDemo] (DEMO_MODE), para demo nunca rodar em terminal
/// real por engano de configuração.
class PrinterFactory {
  static PrinterService create(String sdkCode, {bool allowDemo = false}) {
    switch (sdkCode.trim().toUpperCase()) {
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
      case 'COMPROVANTE_PADRAO':
        // Só layout/pré-visualização: resultado nunca é impressão física.
        return GenericPrinterService();
      case 'MOCK':
        if (!allowDemo) {
          return UnavailablePrinterService(
            'MOCK',
            'Impressora DEMO (MOCK) bloqueada fora do DEMO_MODE. '
                'Nenhum cupom foi impresso.',
          );
        }
        return MockPrinterService();
      default:
        return UnavailablePrinterService(
          sdkCode.trim().toUpperCase(),
          'Driver de impressora desconhecido: "$sdkCode". '
          'Nenhum cupom foi impresso. Procure o suporte/admin.',
        );
    }
  }

  static const List<String> supported = [
    'COMPROVANTE_PADRAO',
    'GERTEC10',
    'SUNMI20',
    'MOCK', // somente com DEMO_MODE
  ];
}
