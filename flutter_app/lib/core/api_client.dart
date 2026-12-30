import 'dart:convert';

import 'package:http/http.dart' as http;
import 'package:uuid/uuid.dart';

import 'app_config.dart';
import 'session.dart';

class ApiException implements Exception {
  ApiException(this.statusCode, this.message);

  final int statusCode;
  final String message;

  @override
  String toString() => 'ApiException($statusCode): $message';
}

/// Cliente HTTP do terminal. O token vem da sessão do operador (login em
/// tempo de execução) — nunca de constante de compilação. Sem sessão válida
/// a chamada nem sai do aparelho (fail closed).
///
/// Toda emissão carrega um `clientRequestId` estável: em caso de timeout, o
/// reenvio devolve o mesmo bilhete em vez de criar uma segunda aposta.
class ApiClient {
  ApiClient({
    required this.config,
    required this.sessionStore,
    http.Client? client,
    DateTime Function()? now,
  })  : _client = client ?? http.Client(),
        _now = now ?? DateTime.now;

  final AppConfig config;
  final SessionStore sessionStore;
  final http.Client _client;
  final DateTime Function() _now;
  static const Uuid _uuid = Uuid();

  static String newClientRequestId() => _uuid.v4();

  Map<String, String> get _headers {
    final session = sessionStore.current;
    if (session == null || !session.isValidAt(_now())) {
      throw ApiException(
          401, 'Sessão ausente ou expirada. Faça login novamente.');
    }
    if (!AppConfig.isSecureBaseUrl(config.apiBaseUrl)) {
      throw ApiException(0, 'API_BASE_URL insegura ou não configurada.');
    }
    return {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ${session.accessToken}',
    };
  }

  String get _base => AppConfig.trimTrailingSlash(config.apiBaseUrl);

  Map<String, dynamic> _decodeBody(http.Response response, String fallback) {
    Object? decoded;
    try {
      decoded = jsonDecode(response.body);
    } catch (_) {
      decoded = null;
    }
    if (response.statusCode >= 400) {
      final message = decoded is Map<String, dynamic>
          ? decoded['error']?.toString() ?? fallback
          : fallback;
      throw ApiException(response.statusCode, message);
    }
    if (decoded is! Map<String, dynamic>) {
      throw ApiException(
          response.statusCode, 'Resposta inesperada do servidor.');
    }
    return decoded;
  }

  Future<Map<String, dynamic>> createTicket({
    required String drawId,
    required String terminalId,
    required Map<String, dynamic> betData,
    required double amount,
    required String clientRequestId,
  }) async {
    final response = await _client
        .post(
          Uri.parse('$_base/v1/tickets'),
          headers: _headers,
          body: jsonEncode({
            'draw_id': drawId,
            'terminal_id': terminalId,
            'bet_data': betData,
            'amount': amount,
            'client_request_id': clientRequestId,
          }),
        )
        .timeout(const Duration(seconds: 20));
    return _decodeBody(response, 'Falha na emissão');
  }

  Future<void> heartbeat({
    required String terminalId,
    required int latencyMs,
    required String printerStatus,
  }) async {
    final response = await _client
        .post(
          Uri.parse(
              '$_base/v1/terminals/${Uri.encodeComponent(terminalId)}/heartbeat'),
          headers: _headers,
          body: jsonEncode({
            'latency_ms': latencyMs,
            'printer_status': printerStatus,
            'app_version': config.appVersion,
          }),
        )
        .timeout(const Duration(seconds: 10));
    // Heartbeat recusado (401/403/409) precisa aparecer para o suporte,
    // não ser engolido como se o terminal estivesse online.
    _decodeBody(response, 'Heartbeat recusado');
  }

  void close() => _client.close();
}
