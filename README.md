# Fortress Lottery Platform

# PAPEL DA IA

Atue simultaneamente como:

- Arquiteto de Software Sênior

- Engenheiro Backend Go/Golang

- Engenheiro Flutter/Dart

- Arquiteto PostgreSQL/Supabase

- Engenheiro de Sistemas Distribuídos

- Engenheiro de Segurança

- Especialista em sistemas POS Android

- Especialista em WebSockets/gRPC

- Especialista em sistemas de sorteios auditáveis

- Engenheiro DevOps/Infraestrutura

- UX/UI Designer especializado em dashboards operacionais

Você deverá projetar e implementar uma plataforma completa, modular, escalável e segura para uma operação de LOTERIAS/SORTEIOS PRÓPRIOS LEGALMENTE AUTORIZADA.

IMPORTANTE:

O sistema deve ser construído como uma plataforma genérica de sorteios e jogos regulamentados.

Quando houver suporte a modalidades inspiradas em modelos tradicionais, como "Bicho", utilize uma camada configurável de regras e somente permita sua operação caso esteja legalmente autorizada na jurisdição de implantação.

Não assumir que qualquer modalidade, aposta, prêmio ou operação financeira é legal sem a respectiva autorização.

O objetivo deste projeto é construir a BASE TECNOLÓGICA completa.

==================================================

# 1. OBJETIVO PRINCIPAL

==================================================

Construir uma plataforma centralizada composta por:

1. Backend central em Go/Golang

2. Aplicativo Flutter para usuários

3. Aplicativo Flutter para terminais POS Android

4. Dashboard administrativo

5. Motor de concursos/sorteios

6. Banco PostgreSQL

7. Sistema de auditoria

8. Sistema de autenticação e autorização

9. Sistema de gerenciamento de terminais

10. Sistema de impressão térmica

11. Sistema de sincronização dos POS

12. Sistema de monitoramento operacional

13. Sistema de contingência de rede

14. API REST

15. Comunicação WebSocket

16. Preparação para gRPC

17. Sistema de hash/auditoria dos bilhetes

18. Sistema de configuração dinâmica de modalidades

19. Sistema de fechamento automático de concursos

20. Sistema de resultados e consulta pública

NÃO criar apenas uma landing page.

NÃO criar um mockup estático.

Construir a base funcional de uma aplicação SaaS/operacional real.

==================================================

# 2. REGRA FUNDAMENTAL DE ARQUITETURA

==================================================

O projeto deve possuir separação clara entre:

- apresentação

- regras de negócio

- infraestrutura

- persistência

- comunicação

- autenticação

- dispositivos

- impressão

- sorteios

- auditoria

Utilizar arquitetura modular.

O sistema deverá permitir adicionar novas modalidades de sorteio sem precisar reescrever o backend inteiro.

Criar um conceito de:

GameType / LotteryType

Exemplos:

MEGA

BICHO

CUSTOM

As regras de cada modalidade devem ficar isoladas.

Criar uma interface conceitual semelhante a:

GameRuleEngine

com responsabilidades:

- validar aposta

- validar quantidade

- validar números

- validar limites

- calcular valor

- validar horário

- validar concurso

- validar resultado

- determinar premiação conforme regras autorizadas

==================================================

# 3. STACK OBRIGATÓRIA

==================================================

BACKEND:

Go / Golang

Preferência:

Go 1.24+

Framework HTTP:

Gin ou Chi

Escolha uma única opção e mantenha consistência.

Banco:

PostgreSQL

Pode utilizar Supabase como infraestrutura PostgreSQL/Auth/Storage quando fizer sentido.

ORM:

Preferencialmente SQLC ou pgx.

Evitar ORM excessivamente pesado no núcleo crítico de processamento.

Cache:

Redis opcional.

Comunicação:

REST

WebSocket

Preparar arquitetura para:

gRPC

FRONTEND:

Flutter

Dart

O mesmo ecossistema Flutter deverá permitir:

- aplicativo do usuário

- aplicativo POS Android

DESIGN SYSTEM:

ShadCN quando aplicável ao ambiente web administrativo.

No Flutter, criar Design System próprio inspirado em:

- Material 3

- Dark Mode

- estética iGaming profissional

- alta legibilidade

- operação rápida

INFRA:

Nginx

Cloudflare quando aplicável

Docker

Docker Compose para ambiente local

Preparar arquitetura para Kubernetes futuramente.

==================================================

# 4. ARQUITETURA GERAL

==================================================

Criar a seguinte arquitetura lógica:

                    ┌──────────────────────┐

                    │      USUÁRIO         │

                    │    Flutter App       │

                    └──────────┬───────────┘

                               │

                               ▼

                    ┌──────────────────────┐

                    │ API / EDGE / WAF     │

                    │ Cloudflare / Nginx   │

                    └──────────┬───────────┘

                               │

                ┌──────────────┴──────────────┐

                │                             │

                ▼                             ▼

        ┌───────────────┐             ┌───────────────┐

        │ Backend Go    │             │ WebSocket     │

        │ REST API      │             │ Gateway       │

        └───────┬───────┘             └───────┬───────┘

                │                             │

                └──────────────┬──────────────┘

                               ▼

                    ┌──────────────────────┐

                    │  DOMAIN / CORE       │

                    │                      │

                    │ Concurso             │

                    │ Bilhete              │

                    │ Modalidades          │

                    │ Validação            │

                    │ Sorteio              │

                    │ Auditoria            │

                    └──────────┬───────────┘

                               │

              ┌────────────────┼─────────────────┐

              │                │                 │

              ▼                ▼                 ▼

       ┌────────────┐   ┌────────────┐   ┌────────────┐

       │ PostgreSQL │   │   Redis    │   │ Audit Log  │

       └────────────┘   └────────────┘   └────────────┘

                    TERMINAIS POS

             ┌──────────────┐

             │ POS Android  │

             │ Flutter      │

             └──────┬───────┘

                    │

              WebSocket/gRPC

                    │

                    ▼

             Backend Go

                    │

                    ▼

             PostgreSQL

SUPORTE:

Inicialmente:

20 terminais POS simultâneos.

A arquitetura deve permitir crescimento futuro para centenas/milhares de terminais sem reescrever o núcleo.

==================================================

# 5. MODELO DE DADOS

==================================================

Criar PostgreSQL corretamente normalizado.

Principais tabelas:

users

roles

permissions

user_roles

retailers

terminals

lotteries

lottery_types

draws

tickets

ticket_items

results

audit_logs

terminal_sessions

terminal_heartbeats

printer_configs

sdk_activations

system_settings

quotes/configurations

Criar migrations.

Criar índices.

Criar foreign keys.

Criar constraints.

Criar timestamps:

created_at

updated_at

Utilizar UTC no backend e conversão para timezone da interface.

==================================================

# 6. TABELA DE CONCURSOS

==================================================

Criar tabela:

draws

Campos mínimos:

id UUID PRIMARY KEY

lottery_type_id

code

start_at

close_at

draw_at

status

result JSONB

result_hash

tickets_hash

created_at

updated_at

Status:

OPEN

CLOSING

CLOSED

DRAWING

DRAWN

CANCELLED

Criar constraint impedindo estados inválidos.

Criar índice:

(status, draw_at)

Criar índice:

(lottery_type_id, draw_at)

==================================================

# 7. TABELA DE BILHETES

==================================================

Criar:

tickets

Campos:

id UUID PRIMARY KEY

draw_id UUID NOT NULL

terminal_id UUID

retailer_id UUID

ticket_number

amount

currency

bet_data JSONB

security_hash

issued_at

created_at

status

metadata JSONB

O campo:

bet_data JSONB

É OBRIGATÓRIO.

Ele deverá suportar diferentes estruturas.

Exemplo Mega:

{

  "game": "MEGA",

  "numbers": [3, 12, 18, 24, 42, 55]

}

Exemplo modalidade tradicional configurável:

{

  "game": "BICHO",

  "type": "MILHAR",

  "number": "1234",

  "position": 1

}

Outro:

{

  "game": "BICHO",

  "type": "GRUPO",

  "group": 7,

  "position": 1

}

Não deixar o JSONB substituir validação.

O backend deve validar rigorosamente o schema antes de persistir.

==================================================

# 8. VALIDAÇÃO DE APOSTAS

==================================================

Criar camada:

internal/domain/validation

Cada modalidade deverá possuir seu próprio validator.

Exemplo:

MegaValidator

BichoValidator

CustomLotteryValidator

A validação deve verificar:

- modalidade

- tipo

- quantidade

- formato

- números

- limites

- concurso

- horário

- valor

- posição

- regras configuradas

NUNCA confiar em validações realizadas somente pelo Flutter.

A validação definitiva ocorre no backend.

==================================================

# 9. MODALIDADE MEGA / DEZENAS

==================================================

Criar suporte genérico para modalidades de seleção de números.

Configuração:

total_numbers

numbers_to_select

min_number

max_number

Exemplo:

total_numbers = 60

numbers_to_select = 6

min_number = 1

max_number = 60

O motor deve impedir:

- números fora do intervalo

- números duplicados

- quantidade incorreta

- valores inválidos

- apostas após encerramento

Essas configurações devem ser armazenadas no banco para permitir novas modalidades.

==================================================

# 10. MODALIDADE TRADICIONAL CONFIGURÁVEL

==================================================

Criar uma engine configurável para modalidades semelhantes ao modelo tradicional de grupos/dezenas/milhar.

Suportar estruturas como:

GRUPO

DEZENA

CENTENA

MILHAR

Exemplo:

{

 "type": "MILHAR",

 "number": "1234",

 "position": 1

}

Validar:

GRUPO:

inteiro dentro do range configurado.

DEZENA:

2 dígitos.

CENTENA:

3 dígitos.

MILHAR:

4 dígitos.

IMPORTANTE:

As regras devem ser configuráveis no banco.

Não espalhar números mágicos pelo código.

==================================================

# 11. TRANSAÇÃO ATÔMICA

==================================================

O salvamento de bilhete deve ser transacional.

Fluxo:

BEGIN

SELECT concurso

FOR UPDATE

Verificar status.

Verificar horário.

Validar modalidade.

Validar aposta.

Gerar número do bilhete.

Gerar hash.

INSERT ticket.

Registrar auditoria.

COMMIT

Se qualquer etapa falhar:

ROLLBACK.

O objetivo é impedir inserção após fechamento do concurso mesmo sob concorrência.

Usar locking apropriado.

Não confiar somente em:

if status == OPEN

fora de uma transação.

==================================================

# 12. HASH DE SEGURANÇA

==================================================

Cada bilhete deve possuir um hash SHA-256.

Criar payload canônico contendo informações como:

ticket_id

draw_id

ticket_number

bet_data

amount

terminal_id

issued_at

Normalizar a serialização.

Gerar:

SHA-256

Armazenar:

security_hash

O QR Code deverá representar uma informação segura de validação.

NÃO colocar dados sensíveis desnecessários no QR Code.

Preferir:

ticket_id

verification_code

security_hash resumido ou identificador seguro

A consulta definitiva deverá ocorrer no backend.

==================================================

# 13. HASH DE AUDITORIA DO CONCURSO

==================================================

Antes do sorteio:

1. bloquear novas apostas

2. selecionar todos os bilhetes válidos

3. ordenar deterministicamente

4. gerar representação canônica

5. concatenar hashes

6. calcular SHA-256

Salvar:

tickets_hash

Esse hash deve representar o conjunto de bilhetes considerado para aquele concurso.

Registrar no audit log:

CONTEST_LOCKED

TICKETS_HASH_CREATED

==================================================

# 14. MOTOR DE SORTEIO

==================================================

Implementar motor de sorteio no backend Go.

Utilizar:

crypto/rand

NÃO utilizar:

math/rand

O sorteio deve possuir:

- identificador do concurso

- timestamp

- resultado

- seed/entropia quando apropriado

- hash do resultado

- hash do conjunto de bilhetes

- registro de auditoria

Criar serviço:

DrawEngine

Responsabilidades:

LockDraw()

GenerateResult()

ValidateResult()

PersistResult()

GenerateAuditHash()

FinalizeDraw()

==================================================

# 15. FECHAMENTO AUTOMÁTICO

==================================================

Cada concurso terá:

draw_at

close_at

Exemplo:

draw_at = 20:00

close_at = 19:55

Após close_at:

NENHUMA nova aposta pode ser aceita.

Implementar proteção em duas camadas:

1. Scheduler/background worker

2. Validação transacional no endpoint

O banco é a autoridade final.

==================================================

# 16. AUDITORIA

==================================================

Criar tabela:

audit_logs

Campos:

id

event_type

actor_id

terminal_id

draw_id

ticket_id

payload JSONB

ip

user_agent

created_at

Registrar eventos:

LOGIN

LOGOUT

TERMINAL_CONNECTED

TERMINAL_DISCONNECTED

TICKET_CREATED

TICKET_REJECTED

DRAW_LOCKED

DRAW_STARTED

DRAW_GENERATED

DRAW_FINALIZED

RESULT_PUBLISHED

SDK_ACTIVATED

PRINTER_ERROR

CONFIG_CHANGED

Logs críticos devem ser append-only.

==================================================

# 17. TERMINAIS POS

==================================================

Suportar inicialmente:

20 POS Android simultâneos.

Cada terminal possui:

terminal_id

device_id

retailer_id

status

last_seen

firmware_version

app_version

sdk_type

created_at

Criar heartbeat.

Exemplo:

POST /api/v1/terminals/heartbeat

ou WebSocket heartbeat.

Dashboard deverá mostrar:

ONLINE

OFFLINE

DEGRADED

BLOCKED

==================================================

# 18. AUTENTICAÇÃO DO TERMINAL

==================================================

Nunca confiar somente em:

terminal_id

Utilizar credenciais próprias do dispositivo.

Fluxo:

1. terminal inicia

2. envia identificação

3. autentica

4. backend verifica terminal

5. verifica revendedor

6. verifica status

7. cria sessão

8. fornece token temporário

9. abre WebSocket

Criar possibilidade futura de:

device certificate

mTLS

==================================================

# 19. WEBSOCKET

==================================================

Criar canal WebSocket:

/ws/terminal

Mensagens:

AUTH

AUTH_OK

HEARTBEAT

BET_REQUEST

BET_ACCEPTED

BET_REJECTED

DRAW_UPDATE

RESULT_UPDATE

SYNC_REQUEST

SYNC_RESPONSE

PRINTER_STATUS

Cada mensagem deve possuir:

id

type

timestamp

payload

request_id

Implementar idempotência.

Se uma mensagem for reenviada:

não criar dois bilhetes.

==================================================

# 20. IDEMPOTÊNCIA

==================================================

Cada venda deverá possuir:

client_request_id

Criar unique constraint apropriada.

Se o POS perder conexão depois de enviar uma aposta e reenviar:

o backend deverá reconhecer a mesma solicitação.

Nunca gerar dois bilhetes para a mesma operação.

==================================================

# 21. API REST

==================================================

Criar endpoints:

POST /api/v1/auth/login

POST /api/v1/terminals/register

POST /api/v1/terminals/heartbeat

GET /api/v1/terminals

GET /api/v1/terminals/:id

GET /api/v1/draws

GET /api/v1/draws/:id

POST /api/v1/draws

POST /api/v1/draws/:id/close

POST /api/v1/draws/:id/draw

GET /api/v1/draws/:id/result

POST /api/v1/tickets

GET /api/v1/tickets/:id

GET /api/v1/tickets/:id/verify

GET /api/v1/sync

Criar OpenAPI/Swagger.

==================================================

# 22. SINCRONIZAÇÃO DOS POS

==================================================

Criar endpoint leve:

GET /api/v1/sync

Retornar somente o que mudou desde:

last_sync_version

ou:

updated_since

Sincronizar:

- concursos

- horários

- status

- resultados publicados

- configurações permitidas

- modalidades

- parâmetros de jogo

Evitar baixar dados desnecessários.

Usar:

ETag

version

timestamp

quando apropriado.

==================================================

# 23. IMPRESSÃO TÉRMICA

==================================================

Criar abstração:

abstract class PrinterService

Métodos:

initialize()

printTicket()

printResult()

printTest()

getStatus()

disconnect()

Implementações:

DefaultPrinterService

GertecPrinterService

SunmiPrinterService

GenericBluetoothPrinterService

Não acoplar regras de negócio ao driver.

==================================================

# 24. FACTORY PATTERN

==================================================

Criar:

PrinterFactory

Exemplo conceitual:

PrinterFactory.create(

    sdkCode

)

Código:

GERTEC10

=> GertecPrinterService

SUNMI20

=> SunmiPrinterService

COMPROVANTE_PADRAO

=> DefaultPrinterService

NONE

=> NullPrinterService

Se nenhum SDK estiver configurado:

modo sem impressão física.

==================================================

# 25. METHOD CHANNEL FLUTTER

==================================================

Criar estrutura:

lib/

  core/

  domain/

  data/

  presentation/

  services/

  printers/

  sdk/

  terminals/

  authentication/

  synchronization/

  features/

Dentro de:

printers/

Criar:

printer_service.dart

printer_factory.dart

default_printer.dart

gertec_printer.dart

sunmi_printer.dart

null_printer.dart

==================================================

# 26. CONFIGURAÇÃO DE SDK

==================================================

Criar tela administrativa:

Configurações

→ Hardware

→ Impressora

→ SDK

Campo:

Código de Ativação do SDK

Exemplos:

GERTEC10

SUNMI20

COMPROVANTE_PADRAO

A configuração deve ser protegida por:

- autenticação

- autorização

- senha/PIN ou permissão administrativa

Não deixar essa tela acessível ao operador comum.

==================================================

# 27. SEGURANÇA DO CÓDIGO SDK

==================================================

IMPORTANTE:

O código de ativação não deve ser tratado como segredo criptográfico absoluto.

Ele serve como configuração/licenciamento interno.

Não armazenar credenciais sensíveis em texto puro.

Se houver segredo real:

usar armazenamento seguro Android.

Flutter:

flutter_secure_storage

quando apropriado.

==================================================

# 28. QR CODE

==================================================

Cada bilhete aprovado deve possuir QR Code.

Conteúdo:

verification identifier

O QR Code deve permitir:

- consultar autenticidade

- identificar bilhete

- verificar concurso

- verificar status

- verificar hash

Criar:

GET /api/v1/tickets/:id/verify

A página de verificação deve ser pública somente para informações não sensíveis.

==================================================

# 29. DASHBOARD ADMINISTRATIVO

==================================================

Criar dashboard Dark Mode.

Estética:

iGaming profissional

moderna

minimalista

alta densidade informacional

Não exagerar em efeitos.

Utilizar cards.

Dashboard:

TOTAL DE TERMINAIS

ONLINE

OFFLINE

CONCURSOS ABERTOS

CONCURSOS FECHADOS

BILHETES PROCESSADOS

VALOR PROCESSADO

ÚLTIMO SORTEIO

STATUS DO BACKEND

==================================================

# 30. MONITORAMENTO DOS 20 POS

==================================================

Criar mapa/grade dos terminais:

POS 01

POS 02

...

POS 20

Cada card:

ID

revendedor

status

último heartbeat

versão

latência

última venda

SDK

impressora

Cores:

ONLINE

OFFLINE

WARNING

BLOCKED

Não utilizar apenas cores.

Adicionar ícones/status textuais para acessibilidade.

==================================================

# 31. TELA PDV

==================================================

Criar interface extremamente rápida.

Fluxo:

Selecionar concurso

Selecionar modalidade

Selecionar tipo de aposta

Informar números

Validar

Mostrar valor

Confirmar

Enviar

Receber confirmação

Gerar QR Code

Imprimir

Mostrar número do bilhete

Operador deve conseguir executar operações com poucos toques.

==================================================

# 32. MODO OFFLINE

==================================================

NÃO permitir apostas offline de forma silenciosa.

Se a conexão com o servidor não estiver disponível:

mostrar:

"Servidor indisponível"

ou

"Operação aguardando sincronização"

Não considerar uma aposta como válida até confirmação definitiva do backend.

Se futuramente houver modo offline regulamentado:

implementar como módulo separado com regras específicas de reconciliação.

==================================================

# 33. FAILOVER DE REDE

==================================================

Criar arquitetura preparada para múltiplas rotas.

ROTA PRIMÁRIA:

endpoint principal

ROTA SECUNDÁRIA:

endpoint alternativo autorizado.

O aplicativo deverá utilizar um:

EndpointResolver

HealthChecker

CircuitBreaker

RetryPolicy

ExponentialBackoff

A lógica deve ser:

PRIMARY

↓

timeout/erro transitório

↓

health check

↓

SECONDARY

↓

quando PRIMARY retornar:

PRIMARY

IMPORTANTE:

Não implementar técnicas para ocultar tráfego ou contornar bloqueios de provedores/autoridades.

A infraestrutura deve utilizar somente VPNs, proxies e endpoints sob controle/autorização do operador.

==================================================

# 34. NGINX / CLOUDFLARE

==================================================

Preparar arquitetura para:

Cloudflare

Nginx

Load Balancer

Não depender de uma única tecnologia.

Criar:

primary.example.com

secondary.example.com

O aplicativo deve conhecer os endpoints autorizados.

Implementar health checks.

Não fazer failover baseado em uma única falha.

Exigir múltiplos erros consecutivos.

==================================================

# 35. CIRCUIT BREAKER

==================================================

Implementar:

CLOSED

OPEN

HALF_OPEN

Exemplo:

5 falhas consecutivas

→ OPEN

aguardar período

→ HALF_OPEN

teste bem sucedido

→ CLOSED

==================================================

# 36. LATÊNCIA

==================================================

O sistema deve ser projetado para aproximadamente 20 POS concorrentes inicialmente.

Não prometer "latência zero".

Objetivo:

baixa latência

processamento previsível

sem bloqueios desnecessários

transações rápidas

pool de conexões otimizado

índices adequados

prepared statements

WebSocket persistente

==================================================

# 37. CONNECTION POOL

==================================================

Configurar PostgreSQL connection pool.

Parâmetros configuráveis:

MaxConns

MinConns

MaxConnLifetime

MaxConnIdleTime

Não utilizar uma conexão por requisição.

==================================================

# 38. CACHE

==================================================

Utilizar Redis opcional para:

- configurações

- concursos

- status dos terminais

- sessões

- rate limit

- dados temporários

NÃO usar Redis como fonte final de verdade dos bilhetes.

PostgreSQL é a fonte de verdade.

==================================================

# 39. RATE LIMIT

==================================================

Criar rate limiting.

Aplicar especialmente:

login

terminal registration

ticket creation

verification

admin endpoints

Separar limites por:

IP

usuário

terminal

==================================================

# 40. RBAC

==================================================

Criar papéis:

SUPER_ADMIN

ADMIN

OPERATOR

RETAILER

AUDITOR

USER

Cada rota deverá possuir autorização adequada.

Exemplo:

somente ADMIN/SUPER_ADMIN pode:

- criar concurso

- fechar concurso

- executar sorteio

- alterar configuração crítica

- ativar SDK

- bloquear terminal

==================================================

# 41. SEGURANÇA

==================================================

Implementar:

JWT ou sessão segura

refresh token

bcrypt/argon2 para senhas

TLS

CORS

CSRF quando aplicável

rate limiting

input validation

SQL injection protection

XSS protection

secure headers

logs

auditoria

secrets via environment variables

Nunca colocar:

senha

API key

JWT secreto

database password

diretamente no código.

==================================================

# 42. BANCO — INTEGRIDADE

==================================================

Utilizar:

UUID

Foreign Keys

CHECK constraints

UNIQUE constraints

Indexes

Transactions

Row-level locking quando necessário.

Criar índices para:

tickets.draw_id

tickets.terminal_id

tickets.created_at

tickets.security_hash

draws.status

draws.draw_at

terminals.retailer_id

terminals.status

==================================================

# 43. ESTRUTURA DO BACKEND GO

==================================================

Criar:

backend/

cmd/

  api/

    main.go

  worker/

    main.go

internal/

  domain/

    draw/

    ticket/

    lottery/

    terminal/

    user/

    audit/

  application/

    draw/

    ticket/

    terminal/

    synchronization/

  infrastructure/

    database/

    redis/

    websocket/

    http/

    security/

  interfaces/

    http/

    websocket/

  config/

  middleware/

  jobs/

migrations/

docs/

tests/

==================================================

# 44. ESTRUTURA FLUTTER

==================================================

Criar:

flutter_app/

lib/

  core/

    config/

    constants/

    errors/

    network/

    security/

    storage/

  domain/

    entities/

    repositories/

    services/

  data/

    models/

    datasources/

    repositories/

  features/

    auth/

    dashboard/

    pdv/

    draws/

    tickets/

    terminals/

    results/

    settings/

    printer/

    synchronization/

  services/

    websocket/

    sync/

    endpoint/

    health/

  printers/

    printer_service.dart

    printer_factory.dart

    null_printer.dart

    default_printer.dart

    gertec_printer.dart

    sunmi_printer.dart

  widgets/

  main.dart

==================================================

# 45. GERENCIAMENTO DE ESTADO

==================================================

Escolher:

Riverpod

ou

Bloc

Escolher UMA abordagem.

Utilizar consistentemente.

==================================================

# 46. NAVEGAÇÃO

==================================================

Criar rotas:

/login

/dashboard

/pdv

/draws

/draws/:id

/tickets

/terminals

/results

/settings

/settings/hardware

/settings/sdk

/audit

==================================================

# 47. TELAS PRINCIPAIS

==================================================

Criar:

LOGIN

DASHBOARD

PDV

CONCURSOS

DETALHE DO CONCURSO

TERMINAIS

RESULTADOS

BILHETES

AUDITORIA

CONFIGURAÇÕES

HARDWARE

SDK

PERFIL

==================================================

# 48. PAINEL DO MOTOR DE SORTEIO

==================================================

Criar tela administrativa:

Painel do Motor de Sorteios

Mostrar:

Concurso

Modalidade

Horário

Contagem regressiva

Status

Quantidade de bilhetes

Hash dos bilhetes

Status da trava

Resultado

Hash do resultado

Logs

Fluxo:

ABERTO

↓

FECHAMENTO

↓

BLOQUEADO

↓

HASH GERADO

↓

SORTEIO

↓

RESULTADO

↓

PUBLICADO

==================================================

# 49. CONTAGEM REGRESSIVA

==================================================

No frontend:

mostrar countdown.

Exemplo:

APOSTAS ENCERRAM EM

00:05:23

Porém:

o countdown do frontend NÃO é autoridade.

O backend sempre valida o horário.

==================================================

# 50. OBSERVABILIDADE

==================================================

Implementar logs estruturados.

Exemplo:

JSON logs.

Campos:

timestamp

level

service

request_id

terminal_id

user_id

duration

status

Preparar integração futura com:

Prometheus

Grafana

OpenTelemetry

==================================================

# 51. HEALTH CHECK

==================================================

Criar:

GET /health

GET /ready

GET /metrics

Health:

API funcionando.

Readiness:

API + banco disponíveis.

==================================================

# 52. TESTES

==================================================

Criar testes unitários para:

MegaValidator

BichoValidator

DrawEngine

HashGenerator

TicketService

TerminalAuthentication

PrinterFactory

EndpointResolver

CircuitBreaker

Criar testes de integração PostgreSQL.

Testar concorrência.

Testar:

20 terminais enviando operações simultâneas.

Testar cenário:

últimos segundos antes do fechamento.

Garantir que nenhuma operação inválida atravesse o fechamento.

==================================================

# 53. TESTE DE CONCORRÊNCIA

==================================================

Criar teste simulando:

20 terminais

múltiplas requisições

mesmo concurso

ao mesmo tempo.

Validar:

ACID

idempotência

ausência de duplicidade

consistência do contador

integridade do hash

==================================================

# 54. ERROS

==================================================

Criar padrão:

{

  "error": {

    "code": "DRAW_CLOSED",

    "message": "O concurso está encerrado",

    "request_id": "..."

  }

}

Nunca retornar stack trace ao cliente.

==================================================

# 55. UX

==================================================

Interface:

Dark Mode

fundo escuro

cards modernos

bordas discretas

tipografia legível

contraste elevado

componentes compactos

feedback visual imediato

loading states

empty states

error states

success states

Não criar visual exageradamente neon.

A aparência deve transmitir:

segurança

tecnologia

velocidade

confiabilidade

==================================================

# 56. DESIGN DO PDV

==================================================

Priorizar velocidade operacional.

Tela dividida:

ESQUERDA:

modalidade

tipo

números

DIREITA:

resumo

valor

concurso

confirmar

Após aprovação:

BILHETE EMITIDO

Número

QR Code

Hash/identificador

botão:

IMPRIMIR

==================================================

# 57. ADMINISTRADOR

==================================================

Administrador deverá conseguir:

criar concurso

configurar modalidade

abrir concurso

fechar concurso

visualizar bilhetes

bloquear terminal

ativar SDK

ver logs

visualizar auditoria

visualizar resultados

visualizar saúde da infraestrutura

==================================================

# 58. TERMINAL

==================================================

Cada terminal deve possuir:

ID único

nome amigável

revendedor

status

token

último heartbeat

versão

SDK

impressora

última sincronização

==================================================

# 59. REVendedor

==================================================

Criar entidade:

retailer

Campos:

id

name

document/configuração conforme legislação aplicável

status

created_at

updated_at

Relacionar:

retailer → terminals

==================================================

# 60. ARQUITETURA DE CONFIGURAÇÃO

==================================================

Não colocar regras fixas no Flutter.

Backend fornece:

modalidades

limites

horários

concursos

configurações.

Flutter renderiza dinamicamente.

==================================================

# 61. CONFIGURAÇÕES JSONB

==================================================

Além de bet_data:

config JSONB

pode armazenar configurações específicas da modalidade.

Exemplo:

{

 "min": 1,

 "max": 60,

 "select": 6

}

Isso permitirá criar novas modalidades sem alteração estrutural excessiva.

==================================================

# 62. MIGRATIONS

==================================================

Criar migrations SQL completas.

Não apenas descrever.

Criar:

001_users.sql

002_retailers.sql

003_terminals.sql

004_lotteries.sql

005_draws.sql

006_tickets.sql

007_audit_logs.sql

etc.

==================================================

# 63. SEED

==================================================

Criar dados de desenvolvimento:

1 SUPER_ADMIN

2 ADMIN

1 RETAILER

20 TERMINAIS

alguns concursos

modalidades

configurações de teste.

Usar dados claramente fictícios.

==================================================

# 64. DOCKER

==================================================

Criar:

docker-compose.yml

Serviços:

api

worker

postgres

redis

nginx

Opcional:

grafana

prometheus

==================================================

# 65. ENV

==================================================

Criar:

.env.example

Nunca criar:

.env

com secrets reais.

Exemplo:

DATABASE_URL=

REDIS_URL=

JWT_SECRET=

PRIMARY_API_URL=

SECONDARY_API_URL=

==================================================

# 66. DOCUMENTAÇÃO

==================================================

Criar:

README.md

docs/

architecture.md

database.md

api.md

terminal.md

printing.md

security.md

deployment.md

failover.md

draw-engine.md

==================================================

# 67. API DOCUMENTATION

==================================================

Gerar documentação OpenAPI.

Descrever:

request

response

status code

authentication

errors

WebSocket messages

==================================================

# 68. SEGURANÇA DO SORTEIO

==================================================

O resultado deve possuir:

result

result_hash

draw_timestamp

tickets_hash

audit_id

O administrador não deve conseguir alterar silenciosamente um resultado já publicado.

Alterações administrativas críticas devem gerar:

audit log

novo evento

identidade do administrador

timestamp

==================================================

# 69. IMPOSSIBILIDADE DE ALTERAÇÃO SILENCIOSA

==================================================

Para registros críticos:

não utilizar DELETE físico.

Preferir:

soft delete

event sourcing parcial

audit trail

append-only logs

==================================================

# 70. BACKUP

==================================================

Preparar estratégia:

backup PostgreSQL

backup incremental

retenção configurável

teste de restauração

Não considerar backup como parte do código do aplicativo.

Documentar.

==================================================

# 71. PRIVACIDADE

==================================================

Aplicar princípio de minimização de dados.

Não armazenar dados pessoais desnecessários.

Mascarar dados sensíveis nos logs.

Nunca registrar:

senhas

tokens completos

segredos

==================================================

# 72. DESENVOLVIMENTO INCREMENTAL

==================================================

NÃO tentar gerar tudo de forma desorganizada em uma única implementação gigante.

Executar por fases, MAS dentro do MESMO projeto.

FASE 1:

Arquitetura

Banco

Autenticação

Usuários

Terminais

FASE 2:

Concursos

Modalidades

Bilhetes

Validação

FASE 3:

WebSocket

POS

Sincronização

FASE 4:

Motor de sorteio

Auditoria

Hashes

FASE 5:

Impressão

SDK

MethodChannel

FASE 6:

Dashboard

Monitoramento

FASE 7:

Failover

Observabilidade

FASE 8:

Testes

Segurança

Documentação

==================================================

# 73. REGRA ABSOLUTA DO LOVABLE

==================================================

ANTES DE CODIFICAR:

1. analisar a estrutura atual do projeto

2. identificar framework existente

3. identificar componentes existentes

4. identificar banco

5. identificar rotas

6. identificar autenticação

7. identificar componentes reutilizáveis

Se este for um projeto novo:

criar arquitetura limpa desde o início.

Se já existir código:

NÃO apagar funcionalidades existentes.

NÃO substituir o projeto inteiro sem necessidade.

NÃO duplicar componentes.

Reutilizar componentes.

==================================================

# 74. ENTREGA ESPERADA

==================================================

Ao implementar:

não retornar apenas explicações.

Criar efetivamente:

interfaces

componentes

rotas

services

models

migrations

API

backend

Flutter

dashboard

WebSocket

autenticação

validações

testes

documentação

==================================================

# 75. PRIORIDADE DE IMPLEMENTAÇÃO

==================================================

Prioridade 1:

Integridade dos dados.

Prioridade 2:

Segurança.

Prioridade 3:

Consistência transacional.

Prioridade 4:

Auditoria.

Prioridade 5:

Confiabilidade.

Prioridade 6:

Performance.

Prioridade 7:

UX.

NUNCA sacrificar integridade financeira ou de bilhetes em favor de velocidade.

==================================================

# 76. CRITÉRIOS DE ACEITAÇÃO

==================================================

O projeto somente será considerado concluído quando:

[ ] PostgreSQL funcionando

[ ] migrations funcionando

[ ] backend Go funcionando

[ ] Flutter funcionando

[ ] autenticação funcionando

[ ] RBAC funcionando

[ ] terminais funcionando

[ ] heartbeat funcionando

[ ] WebSocket funcionando

[ ] criação de concursos funcionando

[ ] fechamento automático funcionando

[ ] validação Mega funcionando

[ ] validação modalidade tradicional configurável funcionando

[ ] JSONB funcionando

[ ] bilhetes funcionando

[ ] idempotência funcionando

[ ] SHA-256 funcionando

[ ] QR Code funcionando

[ ] auditoria funcionando

[ ] motor de sorteio usando crypto/rand

[ ] hash de auditoria funcionando

[ ] dashboard funcionando

[ ] 20 POS simuláveis

[ ] sincronização funcionando

[ ] printer abstraction funcionando

[ ] Factory Pattern funcionando

[ ] MethodChannel preparado

[ ] configuração SDK protegida

[ ] endpoint resolver funcionando

[ ] circuit breaker funcionando

[ ] health check funcionando

[ ] rate limiting funcionando

[ ] testes unitários

[ ] testes de integração

[ ] documentação

[ ] Docker

[ ] .env.example

==================================================

# 77. IMPORTANTE — NÃO FAZER

==================================================

NÃO:

- utilizar math/rand para sorteio

- confiar em validação do frontend

- aceitar aposta depois do fechamento

- permitir duplicação de bilhete

- armazenar senha em texto puro

- colocar secrets no código

- usar Redis como fonte final dos bilhetes

- depender somente do relógio do celular

- permitir alteração silenciosa de resultado

- criar modo offline que confirme bilhete sem servidor

- acoplar regras de negócio à impressora

- acoplar regras de negócio ao fabricante da maquininha

- colocar regras de modalidade diretamente na UI

- utilizar dados fictícios como se fossem produção

- afirmar que a plataforma é legalmente autorizada sem confirmação/licença correspondente

==================================================

# 78. RESULTADO FINAL

==================================================

O resultado deverá ser uma plataforma profissional de infraestrutura para loterias/sorteios autorizados, preparada para:

- Flutter

- Android POS

- Go

- PostgreSQL

- Supabase

- WebSockets

- gRPC futuro

- Redis

- Nginx

- Cloudflare

- múltiplas rotas autorizadas

- impressão térmica

- SDKs de fabricantes

- auditoria criptográfica

- sorteios verificáveis

- múltiplos tipos de jogos

- 20 terminais inicialmente

- expansão futura

A arquitetura deve ser modular.

A aplicação deve ser segura.

A persistência deve ser consistente.

O sorteio deve ser auditável.

Os terminais devem ser autenticados.

Os bilhetes devem ser idempotentes.

O fechamento deve ser transacional.

A impressão deve ser desacoplada.

O frontend não deve possuir autoridade sobre regras críticas.

O backend Go deve ser a autoridade das regras de negócio.

==================================================

# INSTRUÇÃO FINAL PARA EXECUÇÃO

==================================================

Comece analisando o projeto atual.

Depois apresente internamente um plano técnico de implementação.

Em seguida implemente a arquitetura por fases.

Após cada fase, valide:

- compilação

- tipos

- imports

- migrations

- rotas

- integração

- segurança

- testes

Corrija erros encontrados antes de avançar.

Não crie telas falsas apenas para aparentar funcionamento.

Quando uma funcionalidade depender de hardware real, implemente:

1. interface abstrata

2. mock

3. implementação genérica

4. ponto de integração nativo

Quando uma funcionalidade depender de infraestrutura externa, implemente:

1. interface

2. configuração

3. fallback seguro

4. health check

5. documentação

O código deve ser preparado para produção, mas qualquer integração financeira, operação de apostas ou modalidade regulada deve permanecer condicionada às autorizações e regras legais aplicáveis.

PRIORIZE ARQUITETURA, SEGURANÇA, CONSISTÊNCIA E AUDITABILIDADE.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/4bf1e556-ba39-476c-8e8f-b01499075f27).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
