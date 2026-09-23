import 'package:flutter/material.dart';

import 'core/api_client.dart';
import 'core/app_config.dart';
import 'screens/pos_screen.dart';

void main() {
  runApp(const SorteiosPosApp());
}

class SorteiosPosApp extends StatelessWidget {
  const SorteiosPosApp({super.key});

  @override
  Widget build(BuildContext context) {
    const config = AppConfig.fromEnvironment;

    return MaterialApp(
      title: 'Sorteios Core POS',
      theme: ThemeData(
        colorScheme: ColorScheme.fromSeed(
          seedColor: const Color(0xFF00B3A4),
          brightness: Brightness.dark,
        ),
        useMaterial3: true,
      ),
      home: PosScreen(
        // O token de sessão vem do fluxo de login do operador; aqui fica o
        // ponto de integração com o provedor de identidade.
        api: ApiClient(config: config, accessToken: const String.fromEnvironment('ACCESS_TOKEN')),
        sdkCode: const String.fromEnvironment('SDK_CODE', defaultValue: 'COMPROVANTE_PADRAO'),
        terminalId: const String.fromEnvironment('TERMINAL_ID'),
        terminalCode: config.terminalCode,
        drawId: const String.fromEnvironment('DRAW_ID'),
        drawCode: const String.fromEnvironment('DRAW_CODE', defaultValue: '—'),
      ),
    );
  }
}
