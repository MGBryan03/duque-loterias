import 'package:flutter/material.dart';

import 'core/api_client.dart';
import 'core/app_config.dart';
import 'core/session.dart';
import 'screens/login_screen.dart';
import 'screens/pos_screen.dart';

void main() {
  runApp(const DuqueLoteriasPosApp());
}

/// Fluxo fail closed:
/// 1. configuração incompleta/insegura → tela de erro de configuração;
/// 2. sem sessão válida do operador → tela de login (sem atalho demo);
/// 3. só então a tela de venda, com token vindo do login em tempo de
///    execução — nenhuma credencial/sessão embutida no build.
class DuqueLoteriasPosApp extends StatefulWidget {
  const DuqueLoteriasPosApp({super.key, this.config = AppConfig.fromEnvironment});

  final AppConfig config;

  @override
  State<DuqueLoteriasPosApp> createState() => _DuqueLoteriasPosAppState();
}

class _DuqueLoteriasPosAppState extends State<DuqueLoteriasPosApp> {
  final InMemorySessionStore _sessionStore = InMemorySessionStore();
  late final AuthService _auth = authServiceFor(widget.config);
  late final ApiClient _api =
      ApiClient(config: widget.config, sessionStore: _sessionStore);

  @override
  void dispose() {
    _api.close();
    super.dispose();
  }

  bool get _loggedIn {
    final session = _sessionStore.current;
    return session != null && session.isValidAt(DateTime.now());
  }

  @override
  Widget build(BuildContext context) {
    final config = widget.config;
    final Widget home;
    if (!config.isConfigured) {
      home = _ConfigErrorScreen(problems: config.problems);
    } else if (!_loggedIn) {
      home = LoginScreen(
        auth: _auth,
        terminalCode: config.terminalCode,
        onLoggedIn: (session) => setState(() => _sessionStore.save(session)),
      );
    } else {
      home = PosScreen(
        api: _api,
        sdkCode: config.sdkCode,
        terminalId: config.terminalId,
        terminalCode: config.terminalCode,
        drawId: config.drawId,
        drawCode: config.drawCode.isEmpty ? '—' : config.drawCode,
        allowDemoPrinter: config.demoMode,
        onLogout: () => setState(_sessionStore.clear),
      );
    }

    return MaterialApp(
      title: 'Duque Loterias POS',
      theme: ThemeData(
        colorScheme: ColorScheme.fromSeed(
          seedColor: const Color(0xFF00B3A4),
          brightness: Brightness.dark,
        ),
        useMaterial3: true,
      ),
      home: home,
    );
  }
}

class _ConfigErrorScreen extends StatelessWidget {
  const _ConfigErrorScreen({required this.problems});

  final List<String> problems;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Duque Loterias POS')),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Text(
            'Terminal não configurado',
            style: Theme.of(context).textTheme.titleLarge,
          ),
          const SizedBox(height: 12),
          const Text(
            'O acesso está bloqueado até o suporte/admin corrigir a '
            'configuração deste terminal:',
          ),
          const SizedBox(height: 12),
          for (final problem in problems) Text('• $problem'),
        ],
      ),
    );
  }
}
