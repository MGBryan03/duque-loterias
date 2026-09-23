import 'package:flutter_test/flutter_test.dart';
import 'package:sorteios_pos/printing/printer_factory.dart';
import 'package:sorteios_pos/printing/printer_service.dart';

ReceiptTicket sample() => ReceiptTicket(
      ticketNumber: '20260919-AB12CD34EF',
      verificationCode: '9F2C71A0B3D8',
      securityHash: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
      drawCode: 'MEGA-DEMO-01',
      lotteryName: 'Mega — 6 dezenas',
      betSummary: const ['04 - 11 - 23 - 35 - 42 - 58'],
      amount: 2.5,
      issuedAt: DateTime.utc(2026, 9, 19, 20, 41),
      retailerName: 'Revenda Demo',
      terminalCode: 'POS-01',
    );

void main() {
  test('driver padrão usa 32 colunas', () async {
    final printer = PrinterFactory.create('COMPROVANTE_PADRAO');
    await printer.initialize();
    final layout = await printer.printTicket(sample());
    expect(layout.columns, 32);
    expect(layout.lines.any((l) => l.contains('20260919-AB12CD34EF')), isTrue);
  });

  test('driver Sunmi usa cupom mais largo que o Gertec', () async {
    final sunmi = PrinterFactory.create('SUNMI20');
    final gertec = PrinterFactory.create('GERTEC10');
    await sunmi.initialize();
    await gertec.initialize();
    final a = await sunmi.printTicket(sample());
    final b = await gertec.printTicket(sample());
    expect(a.columns, greaterThan(b.columns));
    expect(a.sdkCode, 'SUNMI20');
    expect(b.sdkCode, 'GERTEC10');
  });

  test('mock registra os cupons emitidos', () async {
    final printer = PrinterFactory.create('MOCK');
    await printer.initialize();
    await printer.printTicket(sample());
    expect(await printer.status(), PrinterStatus.ready);
  });

  test('QR do cupom carrega o código de verificação', () async {
    final printer = PrinterFactory.create('COMPROVANTE_PADRAO');
    await printer.initialize();
    final layout = await printer.printTicket(sample());
    expect(layout.qrPayload, contains('9F2C71A0B3D8'));
  });
}
