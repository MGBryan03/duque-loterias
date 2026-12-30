import 'package:flutter/services.dart';

import 'printer_service.dart';
import 'generic_printer.dart';

/// Ponte para o SDK nativo do fabricante via MethodChannel
/// (`sorteios.core/printer`).
///
/// Fail closed: se o canal nativo não existe (emulador, POS sem SDK), se o
/// driver retorna erro ou se não confirma com `true`, a impressão LANÇA
/// [PrinterException]. Nunca devolve sucesso físico sem confirmação — o
/// layout em memória sozinho não é cupom impresso.
///
/// Contrato do lado nativo: `initialize` → bool, `status` → nome do
/// PrinterStatus, `print` → `true` somente depois de imprimir no papel.
class NativePrinterService implements PrinterService {
  NativePrinterService({
    required this.sdkCode,
    required int columns,
    required List<String> header,
    String divider = '-',
    MethodChannel channel = const MethodChannel('sorteios.core/printer'),
  })  : _channel = channel,
        _layout = GenericPrinterService(
          sdkCode: sdkCode,
          columns: columns,
          header: header,
          divider: divider,
        );

  final MethodChannel _channel;

  @override
  final String sdkCode;
  final GenericPrinterService _layout;
  bool _nativeAvailable = false;

  @override
  bool get isDemo => false;

  @override
  Future<void> initialize() async {
    await _layout.initialize();
    try {
      _nativeAvailable =
          await _channel.invokeMethod<bool>('initialize', {'sdk': sdkCode}) ??
              false;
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
    } on MissingPluginException {
      _nativeAvailable = false;
      return PrinterStatus.unknown;
    }
  }

  @override
  Future<PrintResult> printTicket(ReceiptTicket ticket) async {
    final layout = _layout.buildTicketLayout(ticket);
    await _send(layout);
    return PrintResult(layout: layout, physicallyPrinted: true, isDemo: false);
  }

  @override
  Future<PrintResult> printTest() async {
    final layout = _layout.buildTestLayout();
    await _send(layout);
    return PrintResult(layout: layout, physicallyPrinted: true, isDemo: false);
  }

  Future<void> _send(ReceiptLayout layout) async {
    if (!_nativeAvailable) {
      throw PrinterException(
        'Impressora $sdkCode indisponível neste terminal (driver nativo '
        'não respondeu). Nenhum cupom foi impresso.',
      );
    }
    final bool? confirmed;
    try {
      confirmed = await _channel.invokeMethod<bool>('print', {
        'sdk': sdkCode,
        'columns': layout.columns,
        'lines': layout.lines,
        'qr': layout.qrPayload,
      });
    } on PlatformException catch (e) {
      _nativeAvailable = false;
      throw PrinterException(
        'Falha de impressão ($sdkCode): ${e.message ?? e.code}. '
        'Nenhum cupom foi confirmado.',
      );
    } on MissingPluginException {
      _nativeAvailable = false;
      throw PrinterException(
        'Driver de impressão $sdkCode não instalado. Nenhum cupom foi impresso.',
      );
    }
    if (confirmed != true) {
      throw PrinterException(
        'Impressora $sdkCode não confirmou a impressão. '
        'Verifique papel/conexão antes de reimprimir.',
      );
    }
  }

  @override
  Future<void> dispose() async {
    _nativeAvailable = false;
    await _layout.dispose();
  }
}

/// Driver desconhecido ou demo fora de DEMO_MODE: tudo falha explicitamente
/// em vez de cair silenciosamente num layout em memória.
class UnavailablePrinterService implements PrinterService {
  UnavailablePrinterService(this.sdkCode, this.reason);

  @override
  final String sdkCode;
  final String reason;

  @override
  bool get isDemo => false;

  @override
  Future<void> initialize() async {}

  @override
  Future<PrinterStatus> status() async => PrinterStatus.error;

  @override
  Future<PrintResult> printTicket(ReceiptTicket ticket) async =>
      throw PrinterException(reason);

  @override
  Future<PrintResult> printTest() async => throw PrinterException(reason);

  @override
  Future<void> dispose() async {}
}
