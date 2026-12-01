# Etapa 5 — Localização ao vivo e alertas de corrida

**GPS ampliado posteriormente:** a [etapa 7](etapa-7-gps-segundo-plano.md) acrescenta rastreamento explícito em segundo plano no Motorista. As limitações de GPS apenas em primeiro plano descritas abaixo registram a entrega original desta etapa; as credenciais push continuam pendentes.

**Atualização posterior:** o projeto foi separado em Mobilidade Passageiro e Mobilidade Motorista na [etapa 6](etapa-6-apps-separados.md). Os identificadores genéricos desta etapa registram a configuração anterior. Para configurar FCM/APNs agora, use `com.mobilidade.levir.motorista.preview` na versão de teste do Motorista e os perfis de build específicos da etapa 6.

## Situação desta entrega

Código de Realtime e envio push implementados na web, no aplicativo e no banco, com testes locais aprovados. A ativação no projeto Supabase e os testes de entrega em aparelhos ainda não foram confirmados.

O usuário solicitou avisos também com o aplicativo fechado, para Android e iPhone, e informou que possui conta Apple Developer. Criou o projeto Expo `6a228736-f3d9-413e-83e5-0b0ae5f47af3`; esse ID público foi configurado em `app.json`, no `.env` raiz e no `.env` mobile. A configuração Expo resolvida localmente confirmou o ID e os identificadores Android/iOS de teste. O arquivo `supabase/configure-push.local.sql` foi gerado para esse projeto; sua execução não foi confirmada. As credenciais APNs/FCM ainda não foram vinculadas.

A tentativa de verificar a sessão Expo com `eas whoami` não foi executada: a revisão automática de aprovação falhou por limite de uso da sessão. A configuração local foi concluída, mas o vínculo remoto autenticado continua pendente de login e verificação pela CLI. Não foi tentado contornar esse bloqueio.

## Atualizações ao vivo

As migrações `202611170003_realtime.sql` e `202611170004_push.sql` criam os gatilhos e funções da etapa. A cada alteração relevante, o servidor envia um evento mínimo `state_changed` ao canal privado `mobilidade:user:<uuid>`. O evento não leva contatos, coordenadas, endereços ou os registros completos do banco.

A política do canal exige o usuário autenticado dono do UUID. Uma política restritiva adicional protege esse namespace caso outra integração adicione uma política permissiva. Clientes não podem publicar eventos nesse namespace. As regras existentes de leitura de usuários, GPS e corridas permanecem em vigor.

Ao receber o evento, o cliente consulta `get_state`, que continua responsável por autorizar e filtrar os dados. Isso permite atualizar chamadas elegíveis sem abrir a tabela de corridas para todos os motoristas, ou a tabela de usuários para passageiros. Aceite, cancelamento e finalização atualizam os participantes, a administração e os concorrentes que devem retirar a oferta da lista.

Consultas são agrupadas e serializadas para evitar respostas fora de ordem. Ao reconectar, o cliente recupera o estado completo. Com o canal ativo, há uma reconciliação de segurança a cada 30 segundos; durante falha/conexão, uma consulta de contingência a cada cinco segundos. A demonstração local conserva consultas a cada dois segundos. O canal é removido ao sair da sessão; no mobile, também ao passar para segundo plano, e é reaberto quando o app retorna.

O GPS do motorista funciona com sua autorização, enquanto estiver online e com a tela de corridas aberta. Leituras são agrupadas, sem requisições simultâneas, com intervalo mínimo de cinco segundos; precisão estimada pior que 100 metros é descartada. A web também acompanha o GPS enquanto sua tela está visível. Marcadores interpolam as posições recebidas em cerca de 900 ms, sem extrapolar posições futuras nem mover o mapa a cada atualização.

## Alertas com o app aberto e fechado

Dentro do aplicativo, uma nova chamada elegível gera aviso visual e vibração. A web exibe aviso visual e usa vibração quando suportada pelo navegador. O mesmo ID de corrida não gera avisos repetidos durante a sessão. A elegibilidade é fornecida pelo RPC; um broadcast recebido nunca concede acesso nem aceita uma corrida.

Para o aplicativo fechado, o servidor envia uma notificação visível pelo Expo Push Service, que encaminha ao FCM/APNs. O envio usa `pg_net` após a transação, sem depender de um computador ligado e sem esperar uma resposta de rede durante a criação da corrida. A fila privada associa cada corrida/aparelho uma única vez e revalida aprovação, disponibilidade, proximidade e ausência de outra corrida ativa antes do envio ou repetição.

O conteúdo da tela bloqueada é genérico: “Nova corrida disponível”. Não inclui nome, telefone, endereço ou preço do passageiro. O ID da corrida serve apenas para abrir o aplicativo e consultar o estado autorizado novamente. Não existe aceite automático pelo conteúdo de uma notificação.

A notificação tem validade curta de 45 segundos; a fila aceita novas tentativas por até dois minutos, no máximo três envios em falhas transitórias. Um processamento a cada 30 segundos coleta tickets, repete falhas transitórias e verifica os recibos após 15 minutos. `DeviceNotRegistered` desativa o token. Um recibo confirmado significa aceite pelo serviço FCM/APNs, não leitura pelo motorista. Registros operacionais são removidos após sete dias, e aparelhos não renovados expiram em 30 dias.

O motorista ativa/desativa os avisos por aparelho na tela principal ou no perfil. A permissão só é solicitada após o botão de ativação. Registros já autorizados são renovados ao retornar ao app. Logout tenta revogar o aparelho e colocar o motorista offline antes de encerrar a sessão; sem rede, essas atualizações remotas dependem de recuperar a conexão. Preferências de desativação ficam separadas por usuário no armazenamento seguro.

**App fechado não implica GPS em segundo plano.** Os avisos de proximidade usam a última posição enviada. Rastreamento contínuo com o app fechado não foi incluído nesta etapa. A entrega também depende de conexão e das configurações do sistema; no Android, usar “Forçar parada” nos ajustes impede novas notificações até reabrir o app. O teste normal deve incluir app minimizado, tela bloqueada e app encerrado pelo seletor de aplicativos.

## Ativar o banco

Na raiz:

```powershell
node scripts/prepare-realtime-activation.mjs
```

Abra `supabase/activate-realtime.local.sql` e execute o conteúdo **uma única vez** no SQL Editor do projeto Mobilidade, como `postgres`, depois das etapas anteriores. Não repita `activate-routes.local.sql`. As novas tabelas privadas têm RLS habilitada e acesso direto revogado. Não há remoção de usuários, corridas ou lançamentos financeiros.

O script instala Realtime, registro de aparelhos e o processamento da fila. O envio push permanece aguardando configuração do projeto Expo. Verifique a rotina `mobilidade-push-receipts` em Cron e use:

```powershell
node --env-file=.env scripts/check-realtime-activation.mjs
```

Esse diagnóstico apenas confirma o novo RPC e a proteção contra acesso anônimo. A conexão WebSocket autenticada ainda precisa ser validada pelas contas reais.

## Vincular o Expo e preparar as plataformas

Em `apps/mobile`, com conta Expo criada:

```powershell
npx.cmd eas-cli@latest login
npx.cmd eas-cli@latest init
```

O login acontece na sessão do próprio usuário. A configuração dinâmica pode exigir incluir o UUID retornado manualmente: `EXPO_PUBLIC_EAS_PROJECT_ID` no `.env` raiz e no `.env` mobile, ou `expo.extra.eas.projectId` em `app.json`. O sincronizador `npm.cmd run mobile:config` copia o ID público quando definido na raiz. Não enviar senhas, tokens de acesso, arquivo de serviço FCM ou chave APNs pela conversa.

Para builds na nuvem, as variáveis públicas de Supabase/Maps do `.env` mobile precisam estar no ambiente `preview` do Expo. Após vincular o projeto, em `apps/mobile`:

```powershell
npx.cmd eas-cli@latest env:push preview --path .env
```

Confira os valores antes do envio; as variáveis `EXPO_PUBLIC_*` entram no aplicativo. Credenciais administrativas, chave FCM e chave APNs não devem ser colocadas nessas variáveis públicas.

### Android

1. No Firebase, crie/selecione o projeto e cadastre o app Android de teste com pacote `com.mobilidade.levir.preview`.
2. Baixe `google-services.json` para `apps/mobile/google-services.json` e defina `GOOGLE_SERVICES_JSON=./google-services.json` no `.env` mobile. Esse arquivo é diferente da chave de serviço FCM.
3. Cadastre a credencial de serviço FCM V1 no Expo pelo painel de credenciais ou `npx.cmd eas-cli@latest credentials -p android`. Guarde o JSON privado fora de arquivos versionados, por exemplo na pasta ignorada `.credentials`.
4. Se usar EAS Build, disponibilize `GOOGLE_SERVICES_JSON` como variável do tipo arquivo no ambiente `preview`. O caminho do arquivo local não existe automaticamente no servidor de build.
5. Gere uma nova build Android depois dessa configuração. A build local sem Firebase/Project ID serve para testar GPS/Realtime e mantém o push aguardando ativação.

### iPhone

Use a conta Apple Developer informada para configurar a chave APNs e as credenciais de assinatura pelo Expo/EAS. Para instalação interna, registre o iPhone com `npx.cmd eas-cli@latest device:create` antes da build `preview`. É necessário Apple Developer Program ativo para esta modalidade de assinatura e push.

O projeto usa o identificador de teste `com.mobilidade.levir.preview`. O plugin `expo-notifications` está configurado. A geração iOS será pela nuvem EAS, pois o computador atual é Windows. Expo Go não valida o push deste aplicativo; use uma build própria instalada no aparelho.

### Habilitar o envio no banco

Depois de vincular o projeto e configurar as credenciais, na raiz:

```powershell
node --env-file=.env scripts/prepare-push-config.mjs
```

O script exige o Project ID válido e gera `supabase/configure-push.local.sql`. Execute esse arquivo no SQL Editor para vincular o envio ao mesmo projeto Expo da build. Se Enhanced Push Security estiver ativada no Expo, configure `EXPO_PUSH_ACCESS_TOKEN` somente no `.env` privado da raiz antes de gerar o SQL. Esse valor nunca é copiado para o aplicativo.

Gere/instale builds próprias com as configurações finais:

```powershell
cd apps/mobile
npx.cmd eas-cli@latest build --platform android --profile preview
npx.cmd eas-cli@latest build --platform ios --profile preview
```

Esses comandos de conta, credenciais e build na nuvem não foram executados pelo agente nesta entrega. Nenhuma credencial foi criada em nome do usuário.

## Validação

APK local atualizado: `artifacts/android/Mobilidade-tempo-real-teste-arm64.apk`, 31.312.359 bytes, SHA-256 `fa279bf16a10f4fe2777fe3fe05bb37c3250950508e983fc72e1f96788fad1b8`. Build `:app:assembleRelease` concluído, assinatura de teste verificada (mesma das builds anteriores), pacote `com.mobilidade.levir.preview`, ARM64 / Android 7 ou superior, permissão `POST_NOTIFICATIONS` presente. Esta build inclui os módulos push, mas não contém Project ID nem configuração Firebase: os avisos com app fechado permanecem aguardando ativação e nova build após configurar essas credenciais.

No Windows local, o Codegen encontrou volumes diferentes entre dependências em `C:` e o aplicativo via atalho `M:`. Foi usado um init script do Gradle, sem editar os arquivos Android gerados. Para reproduzir, execute `node scripts/prepare-windows-codegen.mjs` na raiz física antes do build; acrescente `--init-script 'M:\.gradle-cache\normalize-codegen.init.gradle'` ao comando Gradle da etapa Android, usando o mesmo `M:` temporário e os parâmetros CMake já documentados. O atalho temporário foi removido após a compilação.

Verificação remota final: `realtime_status` ainda retornou HTTP 404 / `PGRST202`, indicando que a nova ativação não foi confirmada no projeto hospedado. A web compilada foi verificada no servidor local com HTTP 200 e backend Supabase.

44 testes automatizados aprovados, incluindo: canais privados; defesa mesmo diante de política permissiva adicional; destinatários de novas chamadas; remoção após aceite; GPS visível somente aos participantes; finalização que encerra a exposição ao passageiro; agrupamento/reconexão de consultas; cancelamento de respostas após logout; precisão e serialização do GPS; animação de marcadores; token privado; ticket/recibo; desativação de token inválido; repetição de erro transitório e supressão após cancelamento. Falhas Realtime não desfazem a corrida.

As migrações são executadas em PGlite com transporte Realtime/pg_net controlado. Esses testes não simulam uma entrega real por APNs/FCM nem executam as extensões nativas do Supabase. TypeScript/lint mobile e compilação web passaram. Instalação do novo APK, canal WebSocket real, cron no projeto hospedado e entrega em Android/iPhone continuam pendentes de homologação.

Para homologar, use contas separadas: passageiro e motorista aprovado/online perto da origem. Confira indicador “Ao vivo”, solicite uma corrida e observe aviso, lista e marcador. Aceite em um segundo motorista e confira retirada imediata dos demais. Repita com telefone do motorista minimizado, bloqueado e app encerrado, após ativar os avisos. Confira também offline, distância maior que 15 km, aprovação revogada, cancelamento antes de abrir o alerta, logout e perda/retorno de rede. GPS em segundo plano não faz parte desse teste.

Referências: [Broadcast privado](https://supabase.com/docs/guides/realtime/broadcast), [autorização Realtime](https://supabase.com/docs/guides/realtime/authorization), [pg_net](https://supabase.com/docs/guides/database/extensions/pg_net), [Expo Notifications SDK 58](https://docs.expo.dev/versions/v58.0.0/sdk/notifications/), [envio e recibos](https://docs.expo.dev/push-notifications/sending-notifications/), [credenciais FCM](https://docs.expo.dev/push-notifications/fcm-credentials/), [comportamento com app fechado](https://docs.expo.dev/push-notifications/what-you-need-to-know/).
