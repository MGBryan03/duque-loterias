import 'package:flutter/material.dart';

import '../core/api_client.dart';
import '../printing/printer_factory.dart';
import '../printing/printer_service.dart';

/// Tela de venda do terminal. A confirmação só aparece depois que o servidor
/// responde: não existe emissão local nem confirmação otimista.
///
/// Impressão é etapa separada da emissão: se o servidor emitiu e a
/// impressora falhou (ou é demo/pré-visualização), a tela diz exatamente
/// isso e orienta a NÃO reemitir — reimpressão é fluxo de suporte.
class PosScreen extends StatefulWidget {
  const PosScreen({
    super.key,
    required this.api,
    required this.sdkCode,
    required this.terminalId,
    required this.terminalCode,
    required this.drawId,
    required this.drawCode,
    this.allowDemoPrinter = false,
    this.onLogout,
  });

  final ApiClient api;
  final String sdkCode;
  final String terminalId;
  final String terminalCode;
  final String drawId;
  final String drawCode;

  /// Só `true` com DEMO_MODE: libera a impressora mock (claramente demo).
  final bool allowDemoPrinter;
  final VoidCallback? onLogout;

  @override
  State<PosScreen> createState() => _PosScreenState();
}

class _PosScreenState extends State<PosScreen> {
  late final PrinterService _printer;
  final Set<int> _picked = {};
  final TextEditingController _amount = TextEditingController(text: '2.50');
  String? _clientRequestId;
  PrintResult? _printResult;
  String? _notice;
  String? _error;
  bool _sending = false;

  @override
  void initState() {
    super.initState();
    _printer = PrinterFactory.create(
      widget.sdkCode,
      allowDemo: widget.allowDemoPrinter,
    );
    _printer.initialize();
  }

  @override
  void dispose() {
    _printer.dispose();
    _amount.dispose();
    super.dispose();
  }

  Future<void> _emit() async {
    if (_picked.length != 6) {
      setState(() => _error = 'Selecione exatamente 6 dezenas.');
      return;
    }
    final amount = double.tryParse(_amount.text.replaceAll(',', '.'));
    if (amount == null || amount <= 0) {
      setState(() => _error = 'Informe um valor válido.');
      return;
    }

    setState(() {
      _sending = true;
      _error = null;
      _notice = null;
    });

    // O mesmo id é reutilizado em reenvios após falha de rede.
    _clientRequestId ??= ApiClient.newClientRequestId();
    final picked = _picked.toList()..sort();

    final Map<String, dynamic> ticket;
    try {
      ticket = await widget.api.createTicket(
        drawId: widget.drawId,
        terminalId: widget.terminalId,
        betData: {'numbers': picked},
        amount: amount,
        clientRequestId: _clientRequestId!,
      );
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _error = e.message;
        _sending = false;
      });
      return;
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _error = 'Sem resposta do servidor. Tente reenviar a mesma aposta.';
        _sending = false;
      });
      return;
    }

    // Servidor emitiu: a aposta está valendo independentemente da
    // impressão. Limpa a seleção para não reemitir o mesmo bilhete.
    final ticketNumber = ticket['ticket_number'].toString();
    if (!mounted) return;
    setState(() {
      _picked.clear();
      _clientRequestId = null;
      _printResult = null;
    });

    try {
      final result = await _printer.printTicket(
        ReceiptTicket(
          ticketNumber: ticketNumber,
          verificationCode: ticket['verification_code'].toString(),
          securityHash: ticket['security_hash'].toString(),
          drawCode: widget.drawCode,
          lotteryName: 'Sorteio numérico',
          betSummary: [picked.join(' - ')],
          amount: amount,
          issuedAt: DateTime.now(),
          retailerName: 'Revenda',
          terminalCode: widget.terminalCode,
        ),
      );
      if (!mounted) return;
      setState(() {
        _printResult = result;
        _notice = result.physicallyPrinted
            ? 'Bilhete $ticketNumber emitido e cupom impresso.'
            : result.isDemo
                ? 'Bilhete $ticketNumber emitido pelo servidor. '
                    'IMPRESSÃO DEMO: nenhum cupom físico foi impresso.'
                : 'Bilhete $ticketNumber emitido pelo servidor. '
                    'Pré-visualização em tela: nenhum cupom físico foi impresso.';
        _sending = false;
      });
    } on PrinterException catch (e) {
      if (!mounted) return;
      setState(() {
        _error = 'Bilhete $ticketNumber EMITIDO pelo servidor, mas a '
            'impressão falhou: ${e.message} Não reemita a aposta; '
            'procure o suporte para reimpressão.';
        _sending = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _error = 'Bilhete $ticketNumber EMITIDO pelo servidor, mas a '
            'impressão falhou. Não reemita a aposta; procure o suporte '
            'para reimpressão.';
        _sending = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: Text('PDV · ${widget.terminalCode}'),
        actions: [
          if (widget.onLogout != null)
            IconButton(
              icon: const Icon(Icons.logout),
              tooltip: 'Sair',
              onPressed: _sending ? null : widget.onLogout,
            ),
        ],
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Text('Concurso ${widget.drawCode}',
              style: Theme.of(context).textTheme.titleMedium),
          if (_printer.isDemo) ...[
            const SizedBox(height: 8),
            const Text(
              'MODO DEMO: impressora simulada, nenhum cupom físico sai daqui.',
              style:
                  TextStyle(color: Colors.orange, fontWeight: FontWeight.bold),
            ),
          ],
          const SizedBox(height: 12),
          Wrap(
            spacing: 6,
            runSpacing: 6,
            children: List.generate(60, (i) {
              final n = i + 1;
              final selected = _picked.contains(n);
              return ChoiceChip(
                label: Text(n.toString().padLeft(2, '0')),
                selected: selected,
                onSelected: (_) => setState(() {
                  if (selected) {
                    _picked.remove(n);
                  } else if (_picked.length < 6) {
                    _picked.add(n);
                  }
                }),
              );
            }),
          ),
          const SizedBox(height: 16),
          TextField(
            controller: _amount,
            keyboardType: const TextInputType.numberWithOptions(decimal: true),
            decoration:
                const InputDecoration(labelText: 'Valor da aposta (R\$)'),
          ),
          if (_notice != null) ...[
            const SizedBox(height: 12),
            Text(_notice!),
          ],
          if (_error != null) ...[
            const SizedBox(height: 12),
            Text(_error!, style: const TextStyle(color: Colors.red)),
          ],
          const SizedBox(height: 16),
          FilledButton(
            onPressed: _sending ? null : _emit,
            child: Text(_sending ? 'Enviando ao servidor…' : 'Emitir bilhete'),
          ),
          if (_printResult != null) ...[
            const SizedBox(height: 24),
            Text(
              _printResult!.physicallyPrinted
                  ? 'Cupom impresso'
                  : _printResult!.isDemo
                      ? 'Cupom DEMO (não impresso)'
                      : 'Pré-visualização do cupom (não impresso)',
            ),
            const SizedBox(height: 8),
            Container(
              color: const Color(0xFFF7F5EF),
              padding: const EdgeInsets.all(12),
              child: Text(
                _printResult!.layout.lines.join('\n'),
                style: const TextStyle(
                    fontFamily: 'monospace', fontSize: 12, color: Colors.black),
              ),
            ),
          ],
        ],
      ),
    );
  }
}
