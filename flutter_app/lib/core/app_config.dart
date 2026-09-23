/// Configuração do terminal, injetada por ambiente na compilação.
///
/// Nenhum segredo de servidor é embarcado no aplicativo: o POS usa apenas a
/// chave publicável e o token de sessão do operador.
class AppConfig {
  const AppConfig({
    required this.apiBaseUrl,
    required this.terminalCode,
    required this.appVersion,
    required this.heartbeatSeconds,
  });

  final String apiBaseUrl;
  final String terminalCode;
  final String appVersion;
  final int heartbeatSeconds;

  static const AppConfig fromEnvironment = AppConfig(
    apiBaseUrl: String.fromEnvironment('API_BASE_URL', defaultValue: 'http://10.0.2.2:8080'),
    terminalCode: String.fromEnvironment('TERMINAL_CODE', defaultValue: 'POS-DEV'),
    appVersion: String.fromEnvironment('APP_VERSION', defaultValue: '0.1.0'),
    heartbeatSeconds: int.fromEnvironment('HEARTBEAT_SECONDS', defaultValue: 30),
  );
}
