# Etapa 12 — Preparação para TestFlight

## Situação

Perfis TestFlight preparados para Passageiro e Motorista, com distribuição `store`, sem simulador, incremento de build remoto e ambiente EAS `preview`. Expo/EAS autenticado; o projeto remoto foi confirmado como `@gnovak11s-team/mobilidade`, ID `6a228736-f3d9-413e-83e5-0b0ae5f47af3`.

Oito variáveis públicas de backend/mapas foram configuradas no ambiente `preview` do EAS. O arquivo local ignorado `.env.testflight.public` contém somente essa lista permitida. Não foram enviados senha, chave administrativa do Supabase, credencial FCM ou chave privada Apple.

O preflight não interativo do Passageiro carregou o ambiente remoto, inicializou o buildNumber remoto em 1 e chegou à assinatura. Parou com **Credentials are not set up. Run this command again in interactive mode.** Não criou certificado nem gerou/submeteu IPA. A confirmação da assinatura paga do Apple Developer Program continua pendente.

A tentativa interativa relatada pelo usuário também terminou com a referência **Do you have a paid Apple Developer account?**. É necessário verificar a assinatura/equipe no Apple Developer e se o Apple ID usado pertence a ela; esse trecho isolado não comprova ausência de assinatura. O script foi salvo com UTF-8 BOM, compatível com os acentos no Windows PowerShell 5.1. A sintaxe PowerShell foi validada sem iniciar outra build.

## Identidades

| App | Perfil EAS | Bundle ID | Nome instalado |
| --- | --- | --- | --- |
| Passageiro | `passenger-testflight` | `com.mobilidade.levir.passageiro` | Mobilidade Passageiro Beta |
| Motorista | `driver-testflight` | `com.mobilidade.levir.motorista` | Mobilidade Motorista Beta |

Usam os identificadores definitivos para permitir continuidade no App Store Connect. Os APKs de teste continuam com sufixo `.preview`. O Supabase é compartilhado; a build beta continua com pagamentos simulados. Os esquemas de autenticação definitivos já estão listados na etapa 6 e precisam estar autorizados no Supabase hospedado.

## Build e envio

Com assinatura paga ativa e acesso ao App Store Connect, rode em um terminal interativo na raiz:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/build-testflight.ps1 -Role passenger
```

Entre na conta Apple e conclua o código de dois fatores no próprio terminal. Não compartilhe essas credenciais pela conversa. O EAS orienta o cadastro do identificador, certificado de distribuição e perfil de provisionamento. Após a primeira build, repita para Motorista:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/build-testflight.ps1 -Role driver
```

Após cada IPA pronto, use o **ID exato daquela build**, em `apps/mobile`:

```powershell
npx.cmd eas-cli@latest submit --platform ios --profile passenger-testflight --id ID_DA_BUILD_PASSAGEIRO
npx.cmd eas-cli@latest submit --platform ios --profile driver-testflight --id ID_DA_BUILD_MOTORISTA
```

Não use `--latest` indiscriminadamente: os dois apps compartilham um projeto EAS. Confirme o bundle ID do artefato antes de enviar. Os perfis de submissão estão preparados para a configuração interativa; `ascAppId` ainda não foi informado. O EAS pode orientar a criação do registro do app e a configuração das credenciais de submissão. Para automação não interativa posterior, configure cada `ascAppId` e sua autenticação de App Store Connect no EAS.

Após o processamento Apple, selecione a build em **App Store Connect → App → TestFlight** e configure um grupo interno. Testadores internos pertencem à equipe App Store Connect; testadores externos precisam do fluxo Beta App Review. A submissão ao TestFlight não faz a publicação pública do aplicativo na App Store. A build precisa terminar o processamento antes de ficar instalável.

## Mapas e escopo do beta

O perfil específico TestFlight marca `EXPO_PUBLIC_DISTRIBUTION_TARGET=testflight`, usa nome Beta e permite a Demo Key somente para esta avaliação do protótipo. Essa configuração não habilita operação comercial. O perfil público `production` continua recusando Demo Key, incluindo tentativa de injetar a marca de TestFlight no perfil errado.

Consideramos esta entrega um teste do protótipo, com pagamentos simulados; o uso da Demo Key continua sujeito às cotas e aos termos de avaliação do Google. A distribuição técnica `store` exigida pelo TestFlight não transforma este beta em lançamento comercial. Antes de operação real/publicação pública, substitua as integrações demonstrativas e use configuração de mapas própria para produção.

O app usa HTTPS e armazenamento seguro oferecido pelo sistema; foi configurado `usesNonExemptEncryption=false`. Alterações futuras de criptografia exigem reavaliar essa declaração. Push depende das credenciais APNs e da ativação do servidor já descrita na etapa 5; o envio de uma build ao TestFlight não comprova entrega push.

## Verificação local

Os testes verificam distribuição `store`, nomes Beta, identificadores definitivos, ausência de simulador, incremento remoto e preservação do bloqueio de Demo Key na publicação pública. TypeScript e lint passaram. A assinatura e a geração nativa iOS não foram concluídas por falta das credenciais Apple.

Referências: [Expo TestFlight](https://docs.expo.dev/submit/testflight/), [Expo Submit iOS](https://docs.expo.dev/submit/ios/), [Apple TestFlight](https://developer.apple.com/help/app-store-connect/test-a-beta-version/testflight-overview/) e [termos do Maps Demo Project](https://cloud.google.com/terms/maps-platform/demo-project-terms).
