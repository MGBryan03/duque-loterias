import 'package:flutter_test/flutter_test.dart';
import 'package:sorteios_pos/printing/mock_printer.dart';
import 'package:sorteios_pos/printing/printer_factory.dart';
import 'package:sorteios_pos/printing/printer_service.dart';

ReceiptTicket sample() => ReceiptTicket(
      ticketNumber: '20260919-AB12CD34EF',
      verificationCode: '9F2C71A0B3D8',
      securityHash:
          'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
      drawCode: 'MEGA-DEMO-01',
      lotteryName: 'Mega — 6 dezenas',
      betSummary: const ['04 - 11 - 23 - 35 - 42 - 58'],
      amount: 2.5,
      issuedAt: DateTime.utc(2026, 9, 19, 20, 41),
      retailerName: 'Revenda Demo',
      terminalCode: 'POS-01',
    );

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  test('driver padrão monta layout de 32 colunas sem fingir impressão física',
      () async {
    final printer = PrinterFactory.create('COMPROVANTE_PADRAO');
    await printer.initialize();
    final result = await printer.printTicket(sample());
    expect(result.layout.columns, 32);
    expect(
      result.layout.lines.any((l) => l.contains('20260919-AB12CD34EF')),
      isTrue,
    );
    expect(result.physicallyPrinted, isFalse);
    expect(result.isDemo, isFalse);
    expect(await printer.status(), PrinterStatus.unknown);
  });

  test('QR do cupom carrega o código de verificação', () async {
    final printer = PrinterFactory.create('COMPROVANTE_PADRAO');
    await printer.initialize();
    final result = await printer.printTicket(sample());
    expect(result.layout.qrPayload, contains('9F2C71A0B3D8'));
  });

  test('mock é demo explícito: faixa no cupom e sem impressão física',
      () async {
    final printer = PrinterFactory.create('MOCK', allowDemo: true);
    await printer.initialize();
    final result = await printer.printTicket(sample());
    expect(printer.isDemo, isTrue);
    expect(result.isDemo, isTrue);
    expect(result.physicallyPrinted, isFalse);
    expect(result.layout.lines.first, MockPrinterService.demoBanner);
    expect(result.layout.lines.last, MockPrinterService.demoBanner);
  });

  test('mock fora do DEMO_MODE é bloqueado', () async {
    final printer = PrinterFactory.create('MOCK');
    await printer.initialize();
    expect(
      () => printer.printTicket(sample()),
      throwsA(isA<PrinterException>()),
    );
  });

  test('driver desconhecido falha em vez de cair em layout silencioso',
      () async {
    final printer = PrinterFactory.create('SDK_INVENTADO');
    await printer.initialize();
    expect(await printer.status(), PrinterStatus.error);
    expect(
      () => printer.printTicket(sample()),
      throwsA(isA<PrinterException>()),
    );
  });

  test('nativo sem canal (Gertec/Sunmi) nunca retorna sucesso físico',
      () async {
    for (final code in ['GERTEC10', 'SUNMI20']) {
      final printer = PrinterFactory.create(code);
      await printer.initialize();
      expect(await printer.status(), PrinterStatus.unknown, reason: code);
      await expectLater(
        printer.printTicket(sample()),
        throwsA(isA<PrinterException>()),
        reason: code,
      );
    }
  });
}
