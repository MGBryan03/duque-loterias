/// Configuração pública do terminal, injetada na compilação.
///
/// Aqui só entram valores NÃO secretos (URLs públicas, código do terminal).
/// Nenhuma credencial, senha ou token de sessão pode vir de
/// `--dart-define`: qualquer pessoa com o APK extrai essas strings. A sessão
/// nasce do login do operador em tempo de execução (ver `session.dart`).
///
/// Fail closed: sem configuração completa e segura, [problems] lista o que
/// falta e o app não abre a tela de venda.
class AppConfig {
  const AppConfig({
    required this.apiBaseUrl,
    this.authBaseUrl = '',
    required this.terminalId,
    required this.terminalCode,
    required this.sdkCode,
    required this.drawId,
    required this.drawCode,
    required this.appVersion,
    required this.heartbeatSeconds,
    this.demoMode = false,
  });

  /// Base da API Go (ex.: https://api.exemplo.com). Sem barra final.
  final String apiBaseUrl;

  /// Base do provedor de identidade que expõe `POST /v1/auth/login`.
  /// Vazio = login não configurado neste build: ninguém entra (fail closed).
  final String authBaseUrl;

  final String terminalId;
  final String terminalCode;
  final String sdkCode;
  final String drawId;
  final String drawCode;
  final String appVersion;
  final int heartbeatSeconds;

  /// Habilita a impressora mock (DEMO). Nunca ligar em terminal real.
  final bool demoMode;

  static const AppConfig fromEnvironment = AppConfig(
    apiBaseUrl: String.fromEnvironment('API_BASE_URL'),
    authBaseUrl: String.fromEnvironment('AUTH_BASE_URL'),
    terminalId: String.fromEnvironment('TERMINAL_ID'),
    terminalCode: String.fromEnvironment('TERMINAL_CODE'),
    sdkCode: String.fromEnvironment('SDK_CODE'),
    drawId: String.fromEnvironment('DRAW_ID'),
    drawCode: String.fromEnvironment('DRAW_CODE'),
    appVersion: String.fromEnvironment('APP_VERSION', defaultValue: '0.1.0'),
    heartbeatSeconds:
        int.fromEnvironment('HEARTBEAT_SECONDS', defaultValue: 30),
    demoMode: bool.fromEnvironment('DEMO_MODE'),
  );

  bool get authConfigured => authBaseUrl.trim().isNotEmpty;

  /// Problemas que impedem operar. Vazio = configuração utilizável.
  List<String> get problems {
    final out = <String>[];
    if (!isSecureBaseUrl(apiBaseUrl)) {
      out.add(
          'API_BASE_URL ausente ou insegura (use https; http só em localhost/emulador).');
    }
    if (authConfigured && !isSecureBaseUrl(authBaseUrl)) {
      out.add(
          'AUTH_BASE_URL insegura (use https; http só em localhost/emulador).');
    }
    if (terminalId.trim().isEmpty) out.add('TERMINAL_ID não configurado.');
    if (terminalCode.trim().isEmpty) out.add('TERMINAL_CODE não configurado.');
    if (sdkCode.trim().isEmpty) out.add('SDK_CODE não configurado.');
    if (drawId.trim().isEmpty) out.add('DRAW_ID não configurado.');
    if (heartbeatSeconds < 5 || heartbeatSeconds > 3600) {
      out.add('HEARTBEAT_SECONDS fora do intervalo (5–3600).');
    }
    return out;
  }

  bool get isConfigured => problems.isEmpty;

  /// https sempre; http apenas para loopback e para o alias do emulador
  /// Android (10.0.2.2), que não sai da máquina de desenvolvimento.
  static bool isSecureBaseUrl(String raw) {
    final uri = Uri.tryParse(raw.trim());
    if (uri == null || uri.host.isEmpty || uri.userInfo.isNotEmpty) {
      return false;
    }
    if (uri.scheme == 'https') return true;
    if (uri.scheme != 'http') return false;
    return uri.host == 'localhost' ||
        uri.host == '127.0.0.1' ||
        uri.host == '::1' ||
        uri.host == '10.0.2.2';
  }

  static String trimTrailingSlash(String raw) =>
      raw.trim().replaceAll(RegExp(r'/+$'), '');
}
