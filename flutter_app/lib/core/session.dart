import 'dart:convert';

import 'package:http/http.dart' as http;

import 'app_config.dart';

/// Sessão do operador, obtida em tempo de execução pelo login.
///
/// O token nunca é embutido no build, nunca é gravado em log e expira:
/// vencida a validade, o app volta para a tela de login (fail closed).
class Session {
  const Session(
      {required this.accessToken, required this.expiresAt, this.subject});

  final String accessToken;
  final DateTime expiresAt;
  final String? subject;

  bool isValidAt(DateTime now) =>
      accessToken.trim().isNotEmpty && now.isBefore(expiresAt);
}

/// Onde a sessão vive enquanto o app está aberto.
///
/// A implementação em memória some ao fechar o app — o operador loga de
/// novo, o que é seguro. Para persistir entre aberturas, plugar aqui um
/// armazenamento seguro da plataforma (Keychain/Keystore via plugin
/// auditado); nunca SharedPreferences/texto puro.
abstract class SessionStore {
  Session? get current;
  void save(Session session);
  void clear();
}

class InMemorySessionStore implements SessionStore {
  Session? _session;

  @override
  Session? get current => _session;

  @override
  void save(Session session) => _session = session;

  @override
  void clear() => _session = null;
}

class AuthException implements Exception {
  AuthException(this.message);

  final String message;

  @override
  String toString() => message;
}

/// Contrato de login do operador. A senha só trafega na chamada de login,
/// nunca é armazenada pelo app.
abstract class AuthService {
  bool get isConfigured;
  Future<Session> login({required String username, required String password});
}

/// Login não configurado neste build: nega sempre, sem atalho/demo.
class UnconfiguredAuthService implements AuthService {
  const UnconfiguredAuthService();

  @override
  bool get isConfigured => false;

  @override
  Future<Session> login(
      {required String username, required String password}) async {
    throw AuthException(
      'Login não configurado neste terminal. Procure o suporte/admin.',
    );
  }
}

/// Login real preparado contra o provedor de identidade.
///
/// Contrato esperado: `POST {authBaseUrl}/v1/auth/login` com
/// `{"username": "...", "password": "..."}` respondendo 200 com
/// `{"access_token": "<JWT>", "expires_in": <segundos>}` (ou
/// `"expires_at": "<ISO-8601>"`). O JWT precisa trazer papel/escopo e
/// vínculo de terminal nas claims para o backend Go autorizar (ver
/// backend/go/.env.example). Qualquer resposta fora disso é recusada.
class HttpAuthService implements AuthService {
  HttpAuthService(
      {required this.config, http.Client? client, DateTime Function()? now})
      : _client = client ?? http.Client(),
        _now = now ?? DateTime.now;

  final AppConfig config;
  final http.Client _client;
  final DateTime Function() _now;

  @override
  bool get isConfigured =>
      config.authConfigured && AppConfig.isSecureBaseUrl(config.authBaseUrl);

  @override
  Future<Session> login(
      {required String username, required String password}) async {
    if (!isConfigured) {
      throw AuthException(
        'Login não configurado neste terminal. Procure o suporte/admin.',
      );
    }
    if (username.trim().isEmpty || password.isEmpty) {
      throw AuthException('Informe usuário e senha.');
    }

    final http.Response response;
    try {
      response = await _client
          .post(
            Uri.parse(
                '${AppConfig.trimTrailingSlash(config.authBaseUrl)}/v1/auth/login'),
            headers: const {'Content-Type': 'application/json'},
            body:
                jsonEncode({'username': username.trim(), 'password': password}),
          )
          .timeout(const Duration(seconds: 15));
    } catch (_) {
      throw AuthException(
          'Sem resposta do servidor de login. Tente novamente.');
    }

    if (response.statusCode == 401 || response.statusCode == 403) {
      // Mensagem genérica: não revela se o usuário existe.
      throw AuthException('Usuário ou senha inválidos.');
    }
    if (response.statusCode != 200) {
      throw AuthException(
          'Login recusado pelo servidor (${response.statusCode}).');
    }

    final Object? decoded;
    try {
      decoded = jsonDecode(response.body);
    } catch (_) {
      throw AuthException('Resposta de login inválida.');
    }
    if (decoded is! Map<String, dynamic>) {
      throw AuthException('Resposta de login inválida.');
    }
    final token = decoded['access_token'];
    if (token is! String || token.trim().isEmpty) {
      throw AuthException('Resposta de login sem token de sessão.');
    }

    final now = _now();
    DateTime? expiresAt;
    final expiresIn = decoded['expires_in'];
    final expiresAtRaw = decoded['expires_at'];
    if (expiresIn is num && expiresIn > 0) {
      expiresAt = now.add(Duration(seconds: expiresIn.toInt()));
    } else if (expiresAtRaw is String) {
      expiresAt = DateTime.tryParse(expiresAtRaw);
    }
    // Sem validade conhecida não há sessão: fail closed em vez de assumir
    // um prazo qualquer.
    if (expiresAt == null || !expiresAt.isAfter(now)) {
      throw AuthException('Resposta de login sem validade de sessão.');
    }

    final subject = decoded['subject'];
    return Session(
      accessToken: token,
      expiresAt: expiresAt,
      subject: subject is String ? subject : null,
    );
  }
}

/// Escolhe o serviço de login conforme a configuração do build.
AuthService authServiceFor(AppConfig config, {http.Client? client}) {
  if (!config.authConfigured) return const UnconfiguredAuthService();
  return HttpAuthService(config: config, client: client);
}
