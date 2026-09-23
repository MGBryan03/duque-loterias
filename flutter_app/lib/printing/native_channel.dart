import 'package:flutter/services.dart';

import 'printer_service.dart';
import 'generic_printer.dart';

/// Ponte para o SDK nativo do fabricante. Quando o canal nativo não está
/// disponível (emulador, navegador, POS sem SDK instalado), a impressão cai
/// automaticamente para o layout genérico em memória — fallback seguro, sem
/// simular uma impressão bem-sucedida em hardware.
class NativePrinterService implements PrinterService {
  NativePrinterService({
    required this.sdkCode,
    required int columns,
    required List<String> header,
    String divider = '-',
  }) : _fallback = GenericPrinterService(
          sdkCode: sdkCode,
          columns: columns,
          header: header,
          divider: divider,
        );

  static const MethodChannel _channel = MethodChannel('sorteios.core/printer');

  @override
  final String sdkCode;
  final GenericPrinterService _fallback;
  bool _nativeAvailable = false;

  @override
  Future<void> initialize() async {
    await _fallback.initialize();
    try {
      _nativeAvailable =
          await _channel.invokeMethod<bool>('initialize', {'sdk': sdkCode}) ?? false;
    } on PlatformException {
      _nativeAvailable = false;
    } on MissingPluginException {
      _nativeAvailable = false;
    }
  }

  @override
  Future<PrinterStatus> status() async {
    if (!_nativeAvailable) return PrinterStatus.unknown;
    try {
      final raw = await _channel.invokeMethod<String>('status');
      return PrinterStatus.values.firstWhere(
        (s) => s.name == raw,
        orElse: () => PrinterStatus.unknown,
      );
    } on PlatformException {
      return PrinterStatus.error;
    }
  }

  @override
  Future<ReceiptLayout> printTicket(ReceiptTicket ticket) async {
    final layout = await _fallback.printTicket(ticket);
    await _send(layout);
    return layout;
  }

  @override
  Future<ReceiptLayout> printTest() async {
    final layout = await _fallback.printTest();
    await _send(layout);
    return layout;
  }

  Future<void> _send(ReceiptLayout layout) async {
    if (!_nativeAvailable) return;
    try {
      await _channel.invokeMethod('print', {
        'sdk': sdkCode,
        'columns': layout.columns,
        'lines': layout.lines,
        'qr': layout.qrPayload,
      });
    } on PlatformException {
      _nativeAvailable = false;
    }
  }

  @override
  Future<void> dispose() async {
    _nativeAvailable = false;
    await _fallback.dispose();
  }
}
