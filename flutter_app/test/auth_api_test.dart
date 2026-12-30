import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:sorteios_pos/core/api_client.dart';
import 'package:sorteios_pos/core/app_config.dart';
import 'package:sorteios_pos/core/session.dart';
import 'package:sorteios_pos/screens/login_screen.dart';

AppConfig config({String authBaseUrl = 'https://idp.example'}) => AppConfig(
      apiBaseUrl: 'https://api.example',
      authBaseUrl: authBaseUrl,
      terminalId: 'term-1',
      terminalCode: 'POS-01',
      sdkCode: 'GERTEC10',
      drawId: 'draw-1',
      drawCode: 'D1',
      appVersion: '0.1.0',
      heartbeatSeconds: 30,
    );

void main() {
  group('AppConfig fail closed', () {
    test('configuração completa e https é aceita', () {
      expect(config().isConfigured, isTrue);
    });

    test('http remoto e campos vazios bloqueiam', () {
      const bad = AppConfig(
        apiBaseUrl: 'http://api.example',
        terminalId: '',
        terminalCode: '',
        sdkCode: '',
        drawId: '',
        drawCode: '',
        appVersion: '0.1.0',
        heartbeatSeconds: 30,
      );
      expect(bad.isConfigured, isFalse);
      expect(bad.problems.length, greaterThan(1));
    });

    test('http só em localhost/emulador', () {
      expect(AppConfig.isSecureBaseUrl('http://10.0.2.2:8080'), isTrue);
      expect(AppConfig.isSecureBaseUrl('http://localhost:8080'), isTrue);
      expect(AppConfig.isSecureBaseUrl('http://192.168.0.10:8080'), isFalse);
      expect(AppConfig.isSecureBaseUrl('https://api.example'), isTrue);
      expect(AppConfig.isSecureBaseUrl(''), isFalse);
    });
  });

  group('login', () {
    test('sem AUTH_BASE_URL o login nega sempre', () async {
      final auth = authServiceFor(config(authBaseUrl: ''));
      expect(auth.isConfigured, isFalse);
      await expectLater(
        auth.login(username: 'operador', password: 'qualquer'),
        throwsA(isA<AuthException>()),
      );
    });

    test('login real devolve sessão com validade', () async {
      final client = MockClient((request) async {
        expect(request.url.path, '/v1/auth/login');
        final body = jsonDecode(request.body) as Map<String, dynamic>;
        expect(body['username'], 'operador');
        return http.Response(
          jsonEncode({'access_token': 'jwt-de-teste', 'expires_in': 3600}),
          200,
          headers: {'content-type': 'application/json'},
        );
      });
      final auth = HttpAuthService(config: config(), client: client);
      final session = await auth.login(username: 'operador', password: 'x');
      expect(session.accessToken, 'jwt-de-teste');
      expect(session.isValidAt(DateTime.now()), isTrue);
    });

    test('credencial errada e resposta sem validade são recusadas', () async {
      final denied = HttpAuthService(
        config: config(),
        client: MockClient((_) async => http.Response('{}', 401)),
      );
      await expectLater(
        denied.login(username: 'operador', password: 'errada'),
        throwsA(
          isA<AuthException>().having(
            (e) => e.message,
            'message',
            contains('inválidos'),
          ),
        ),
      );

      final noExpiry = HttpAuthService(
        config: config(),
        client: MockClient(
          (_) async => http.Response(
            jsonEncode({'access_token': 'jwt-sem-validade'}),
            200,
          ),
        ),
      );
      await expectLater(
        noExpiry.login(username: 'operador', password: 'x'),
        throwsA(isA<AuthException>()),
      );
    });
  });

  group('ApiClient sem sessão válida não chama a rede', () {
    test('sem login: 401 local', () async {
      var called = false;
      final api = ApiClient(
        config: config(),
        sessionStore: InMemorySessionStore(),
        client: MockClient((_) async {
          called = true;
          return http.Response('{}', 200);
        }),
      );
      await expectLater(
        api.heartbeat(
            terminalId: 'term-1', latencyMs: 1, printerStatus: 'ready'),
        throwsA(isA<ApiException>().having((e) => e.statusCode, 'code', 401)),
      );
      expect(called, isFalse);
    });

    test('sessão expirada: 401 local', () async {
      final store = InMemorySessionStore()
        ..save(Session(
          accessToken: 'jwt-vencido',
          expiresAt: DateTime.now().subtract(const Duration(minutes: 1)),
        ));
      final api = ApiClient(
        config: config(),
        sessionStore: store,
        client: MockClient((_) async => http.Response('{}', 200)),
      );
      await expectLater(
        api.createTicket(
          drawId: 'draw-1',
          terminalId: 'term-1',
          betData: const {},
          amount: 2.5,
          clientRequestId: 'r1',
        ),
        throwsA(isA<ApiException>().having((e) => e.statusCode, 'code', 401)),
      );
    });

    test('heartbeat recusado pelo servidor aparece como erro', () async {
      final store = InMemorySessionStore()
        ..save(Session(
          accessToken: 'jwt-valido',
          expiresAt: DateTime.now().add(const Duration(hours: 1)),
        ));
      final api = ApiClient(
        config: config(),
        sessionStore: store,
        client: MockClient((request) async {
          expect(request.headers['Authorization'], 'Bearer jwt-valido');
          return http.Response(jsonEncode({'error': 'acesso negado'}), 403);
        }),
      );
      await expectLater(
        api.heartbeat(
            terminalId: 'term-1', latencyMs: 1, printerStatus: 'ready'),
        throwsA(isA<ApiException>().having((e) => e.statusCode, 'code', 403)),
      );
    });
  });

  testWidgets('tela de login sem configuração bloqueia e avisa',
      (tester) async {
    var loggedIn = false;
    await tester.pumpWidget(
      MaterialApp(
        home: LoginScreen(
          auth: const UnconfiguredAuthService(),
          terminalCode: 'POS-01',
          onLoggedIn: (_) => loggedIn = true,
        ),
      ),
    );
    expect(find.textContaining('Login não configurado'), findsOneWidget);
    await tester.enterText(find.byType(TextField).first, 'operador');
    await tester.enterText(find.byType(TextField).last, 'senha');
    await tester.tap(find.text('Entrar'));
    await tester.pumpAndSettle();
    expect(loggedIn, isFalse);
    expect(find.textContaining('Login não configurado'), findsWidgets);
  });
}
