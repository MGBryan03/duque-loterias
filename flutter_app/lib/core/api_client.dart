import 'dart:convert';

import 'package:http/http.dart' as http;
import 'package:uuid/uuid.dart';

import 'app_config.dart';

class ApiException implements Exception {
  ApiException(this.statusCode, this.message);

  final int statusCode;
  final String message;

  @override
  String toString() => 'ApiException($statusCode): $message';
}

/// Cliente HTTP do terminal. Toda emissão carrega um `clientRequestId`
/// estável: em caso de timeout, o reenvio devolve o mesmo bilhete em vez de
/// criar uma segunda aposta.
class ApiClient {
  ApiClient({required this.config, required this.accessToken, http.Client? client})
      : _client = client ?? http.Client();

  final AppConfig config;
  final String accessToken;
  final http.Client _client;
  static const Uuid _uuid = Uuid();

  static String newClientRequestId() => _uuid.v4();

  Map<String, String> get _headers => {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer $accessToken',
      };

  Future<Map<String, dynamic>> createTicket({
    required String drawId,
    required String terminalId,
    required Map<String, dynamic> betData,
    required double amount,
    required String clientRequestId,
  }) async {
    final response = await _client
        .post(
          Uri.parse('${config.apiBaseUrl}/v1/tickets'),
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

    final body = jsonDecode(response.body) as Map<String, dynamic>;
    if (response.statusCode >= 400) {
      throw ApiException(response.statusCode, body['error']?.toString() ?? 'Falha na emissão');
    }
    return body;
  }

  Future<void> heartbeat({
    required String terminalId,
    required int latencyMs,
    required String printerStatus,
  }) async {
    await _client
        .post(
          Uri.parse('${config.apiBaseUrl}/v1/terminals/$terminalId/heartbeat'),
          headers: _headers,
          body: jsonEncode({
            'latency_ms': latencyMs,
            'printer_status': printerStatus,
            'app_version': config.appVersion,
          }),
        )
        .timeout(const Duration(seconds: 10));
  }

  void close() => _client.close();
}
