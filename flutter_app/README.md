# POS Flutter — Sorteios Core

Aplicativo de referência para terminais POS Android.

## Estrutura

```
lib/main.dart                      bootstrap
lib/core/api_client.dart           cliente HTTP com idempotência
lib/core/app_config.dart           configuração por ambiente
lib/printing/printer_service.dart  interface abstrata de impressão
lib/printing/mock_printer.dart     mock para desenvolvimento
lib/printing/generic_printer.dart  implementação genérica (ESC/POS)
lib/printing/native_channel.dart   ponte MethodChannel para SDK nativo
lib/printing/printer_factory.dart  seleção pelo código de ativação do SDK
lib/screens/pos_screen.dart        tela de venda
```

## Hardware

A impressão segue o contrato de quatro camadas: interface abstrata, mock,
implementação genérica ESC/POS e ponto de integração nativo por `MethodChannel`
(`sorteios.core/printer`), onde entram os SDKs Gertec e Sunmi.

## Regras

- Nenhuma venda é confirmada offline: o servidor é a autoridade.
- Toda emissão envia `clientRequestId` para idempotência.
- Modalidades reguladas só operam com autorização legal ativa no backend.
