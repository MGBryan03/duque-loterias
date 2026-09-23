import 'package:flutter/material.dart';

import '../core/api_client.dart';
import '../printing/printer_factory.dart';
import '../printing/printer_service.dart';

/// Tela de venda do terminal. A confirmação só aparece depois que o servidor
/// responde: não existe emissão local nem confirmação otimista.
class PosScreen extends StatefulWidget {
  const PosScreen({
    super.key,
    required this.api,
    required this.sdkCode,
    required this.terminalId,
    required this.terminalCode,
    required this.drawId,
    required this.drawCode,
  });

  final ApiClient api;
  final String sdkCode;
  final String terminalId;
  final String terminalCode;
  final String drawId;
  final String drawCode;

  @override
  State<PosScreen> createState() => _PosScreenState();
}

class _PosScreenState extends State<PosScreen> {
  late final PrinterService _printer;
  final Set<int> _picked = {};
  final TextEditingController _amount = TextEditingController(text: '2.50');
  String? _clientRequestId;
  ReceiptLayout? _layout;
  String? _error;
  bool _sending = false;

  @override
  void initState() {
    super.initState();
    _printer = PrinterFactory.create(widget.sdkCode);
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
    });

    // O mesmo id é reutilizado em reenvios após falha de rede.
    _clientRequestId ??= ApiClient.newClientRequestId();

    try {
      final ticket = await widget.api.createTicket(
        drawId: widget.drawId,
        terminalId: widget.terminalId,
        betData: {'numbers': (_picked.toList()..sort())},
        amount: amount,
        clientRequestId: _clientRequestId!,
      );

      final layout = await _printer.printTicket(
        ReceiptTicket(
          ticketNumber: ticket['ticket_number'].toString(),
          verificationCode: ticket['verification_code'].toString(),
          securityHash: ticket['security_hash'].toString(),
          drawCode: widget.drawCode,
          lotteryName: 'Sorteio numérico',
          betSummary: [(_picked.toList()..sort()).join(' - ')],
          amount: amount,
          issuedAt: DateTime.now(),
          retailerName: 'Revenda',
          terminalCode: widget.terminalCode,
        ),
      );

      if (!mounted) return;
      setState(() {
        _layout = layout;
        _picked.clear();
        _clientRequestId = null;
      });
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() => _error = e.message);
    } catch (_) {
      if (!mounted) return;
      setState(() => _error = 'Sem resposta do servidor. Tente reenviar a mesma aposta.');
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text('PDV · ${widget.terminalCode}')),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Text('Concurso ${widget.drawCode}', style: Theme.of(context).textTheme.titleMedium),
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
            decoration: const InputDecoration(labelText: 'Valor da aposta (R\$)'),
          ),
          if (_error != null) ...[
            const SizedBox(height: 12),
            Text(_error!, style: const TextStyle(color: Colors.red)),
          ],
          const SizedBox(height: 16),
          FilledButton(
            onPressed: _sending ? null : _emit,
            child: Text(_sending ? 'Enviando ao servidor…' : 'Emitir bilhete'),
          ),
          if (_layout != null) ...[
            const SizedBox(height: 24),
            const Text('Cupom impresso'),
            const SizedBox(height: 8),
            Container(
              color: const Color(0xFFF7F5EF),
              padding: const EdgeInsets.all(12),
              child: Text(
                _layout!.lines.join('\n'),
                style: const TextStyle(fontFamily: 'monospace', fontSize: 12, color: Colors.black),
              ),
            ),
          ],
        ],
      ),
    );
  }
}
