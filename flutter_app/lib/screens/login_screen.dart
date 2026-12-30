import 'package:flutter/material.dart';

import '../core/session.dart';

/// Tela de login do operador. Sem login válido não há tela de venda:
/// não existe usuário demo, senha padrão nem atalho embutido no app.
class LoginScreen extends StatefulWidget {
  const LoginScreen({
    super.key,
    required this.auth,
    required this.onLoggedIn,
    this.terminalCode = '',
  });

  final AuthService auth;
  final ValueChanged<Session> onLoggedIn;
  final String terminalCode;

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final TextEditingController _username = TextEditingController();
  final TextEditingController _password = TextEditingController();
  String? _error;
  bool _sending = false;

  @override
  void dispose() {
    _username.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    setState(() {
      _sending = true;
      _error = null;
    });
    try {
      final session = await widget.auth.login(
        username: _username.text,
        password: _password.text,
      );
      if (!mounted) return;
      widget.onLoggedIn(session);
    } on AuthException catch (e) {
      if (!mounted) return;
      setState(() => _error = e.message);
    } catch (_) {
      if (!mounted) return;
      setState(() => _error = 'Falha no login. Tente novamente.');
    } finally {
      // Senha não fica na tela depois da tentativa.
      _password.clear();
      if (mounted) setState(() => _sending = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final configured = widget.auth.isConfigured;
    return Scaffold(
      appBar: AppBar(
        title: Text(
          widget.terminalCode.isEmpty
              ? 'Duque Loterias POS'
              : 'PDV · ${widget.terminalCode}',
        ),
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Text(
            'Login do operador',
            style: Theme.of(context).textTheme.titleLarge,
          ),
          const SizedBox(height: 16),
          if (!configured) ...[
            const Text(
              'Login não configurado neste terminal (AUTH_BASE_URL ausente). '
              'O acesso está bloqueado — procure o suporte/admin.',
              style: TextStyle(color: Colors.orange),
            ),
            const SizedBox(height: 16),
          ],
          TextField(
            controller: _username,
            autocorrect: false,
            enableSuggestions: false,
            decoration: const InputDecoration(labelText: 'Usuário'),
          ),
          const SizedBox(height: 12),
          TextField(
            controller: _password,
            obscureText: true,
            autocorrect: false,
            enableSuggestions: false,
            decoration: const InputDecoration(labelText: 'Senha'),
            onSubmitted: (_) => _sending ? null : _submit(),
          ),
          if (_error != null) ...[
            const SizedBox(height: 12),
            Text(_error!, style: const TextStyle(color: Colors.red)),
          ],
          const SizedBox(height: 16),
          FilledButton(
            onPressed: _sending ? null : _submit,
            child: Text(_sending ? 'Entrando…' : 'Entrar'),
          ),
        ],
      ),
    );
  }
}
