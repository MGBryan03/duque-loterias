# POS Flutter — Duque Loterias

Aplicativo de referência para terminais POS Android.

## Estrutura

```
lib/main.dart                      bootstrap fail closed (config → login → PDV)
lib/core/app_config.dart           configuração pública por ambiente (sem segredos)
lib/core/session.dart              sessão do operador + login real preparado
lib/core/api_client.dart           cliente HTTP com idempotência
lib/printing/printer_service.dart  contrato + PrintResult (físico vs demo)
lib/printing/mock_printer.dart     mock DEMO explícito (só com DEMO_MODE)
lib/printing/generic_printer.dart  layout ESC/POS em memória (pré-visualização)
lib/printing/native_channel.dart   ponte MethodChannel para SDK nativo
lib/printing/printer_factory.dart  seleção pelo código de ativação do SDK
lib/screens/login_screen.dart      login do operador
lib/screens/pos_screen.dart        tela de venda
```

## Segurança / suporte

- **Nenhuma credencial ou sessão embutida no build.** `--dart-define` só
  carrega valores públicos (`API_BASE_URL`, `AUTH_BASE_URL`, `TERMINAL_ID`,
  `TERMINAL_CODE`, `SDK_CODE`, `DRAW_ID`, `DRAW_CODE`, `DEMO_MODE`).
  Token/senha em dart-define seriam extraíveis do APK — não usar.
- **Login real preparado, fail closed:** sem `AUTH_BASE_URL` (https; http só
  localhost/emulador) ninguém entra — não há usuário demo nem senha padrão.
  Contrato esperado do provedor: `POST {AUTH_BASE_URL}/v1/auth/login`
  `{"username","password"}` → `200 {"access_token": "<JWT>",
  "expires_in": <segundos>}`. O JWT precisa trazer papel/escopo e vínculo
  de terminal nas claims para o backend Go autorizar.
- Sessão vive em memória e expira; sem sessão válida o `ApiClient` nem
  chama a rede. Persistência futura só via armazenamento seguro da
  plataforma (Keychain/Keystore), nunca texto puro.
- Configuração incompleta/insegura abre tela de erro de configuração, não
  a tela de venda.

## Impressão: nunca sucesso físico falso

- `PrintResult.physicallyPrinted` só é `true` quando o driver nativo
  confirma (`print` retorna `true` depois de imprimir no papel).
- Mock é **DEMO** explícito: faixa no cupom, aviso na tela e só existe com
  `DEMO_MODE=true`. Layout genérico é pré-visualização. Driver desconhecido
  ou nativo ausente lança erro claro — sem fallback silencioso.
- Se o servidor emitiu e a impressão falhou, a tela avisa para não reemitir
  e procurar suporte para reimpressão.

## Hardware

A impressão segue o contrato de quatro camadas: interface abstrata, mock,
layout genérico ESC/POS e ponto de integração nativo por `MethodChannel`
(`sorteios.core/printer`), onde entram os SDKs Gertec e Sunmi.

## Regras

- Nenhuma venda é confirmada offline: o servidor é a autoridade.
- Toda emissão envia `clientRequestId` para idempotência.
- Modalidades reguladas só operam com autorização legal ativa no backend.

## Testes

```bash
flutter analyze
flutter test
```
