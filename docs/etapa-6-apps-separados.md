# Etapa 6 — Mobilidade Passageiro e Mobilidade Motorista

## Organização

Dois aplicativos instaláveis, com a mesma base de código em `apps/mobile` e o mesmo Supabase. Cada build seleciona seu público por `EXPO_PUBLIC_APP_ROLE=passenger` ou `driver`. Não há mais seleção entre passageiro e motorista no cadastro mobile.

| Aplicativo | Android/iOS de teste | Android/iOS de produção |
| --- | --- | --- |
| Mobilidade Passageiro | `com.mobilidade.levir.passageiro.preview` | `com.mobilidade.levir.passageiro` |
| Mobilidade Motorista | `com.mobilidade.levir.motorista.preview` | `com.mobilidade.levir.motorista` |

As versões podem coexistir no mesmo telefone, inclusive junto da antiga build genérica. Os novos aplicativos começam com sua própria sessão; não apagam contas nem dados no Supabase. O armazenamento de autenticação também usa uma chave distinta por público. O painel administrativo continua na web.

Cadastros por e-mail e SMS recebem o perfil fixo da versão. Login e restauração de sessão verificam o papel retornado pelo servidor e encerram a sessão local se ele não corresponder ao aplicativo. Administradores são direcionados ao painel web. A carteira e os avisos de motorista não ficam disponíveis na versão Passageiro; a carteira também é protegida na navegação por links diretos.

As permissões reais continuam sendo aplicadas pelos RPCs/RLS do Supabase. Esta separação de interfaces não substitui a autorização do servidor nem modifica o papel de contas existentes. Cada conta atual possui um perfil; para testar os dois papéis, use contas distintas.

## Executar e gerar builds

Na raiz, os comandos selecionam explicitamente a versão:

```powershell
npm.cmd run mobile:passageiro
npm.cmd run mobile:motorista
```

Execute uma sessão Metro por vez, ou selecione portas diferentes se necessário. A configuração padrão, sem escolha explícita, abre o Passageiro.

Builds EAS (em `apps/mobile`):

```powershell
npx.cmd eas-cli@latest build --platform android --profile passenger-preview
npx.cmd eas-cli@latest build --platform android --profile driver-preview
npx.cmd eas-cli@latest build --platform ios --profile passenger-preview
npx.cmd eas-cli@latest build --platform ios --profile driver-preview
```

Para lojas, os perfis são `passenger-production` e `driver-production`. Os aliases anteriores `preview` e `production` agora selecionam Passageiro. As credenciais, a assinatura e o cadastro nas lojas correspondem a cada identificador, embora o projeto Expo continue compartilhado: `6a228736-f3d9-413e-83e5-0b0ae5f47af3`, slug `mobilidade`.

Os perfis de produção continuam recusando a Maps Demo Key. As builds iOS exigem assinatura/distribuição pela conta Apple/EAS e não foram geradas no computador Windows.

Para reproduzir os APKs de teste no ambiente Windows instalado:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/build-mobile-android.ps1 -Role passenger
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/build-mobile-android.ps1 -Role driver
```

O script usa Expo prebuild, JDK/SDK locais e um atalho temporário `M:`; restaura as variáveis e remove o atalho ao concluir. Verifica assinatura, identificador Android e `extra.appRole` dentro do APK antes de copiá-lo. Execute sequencialmente: os dois builds compartilham a pasta Android gerada.

## Links de autenticação

Cada aplicativo tem seu próprio esquema para evitar que o telefone abra o app errado. Em **Supabase → Authentication → URL Configuration → Redirect URLs**, acrescente as URLs abaixo. Não é necessário remover as URLs web e antigas já autorizadas.

```text
mobilidade-passageiro-teste://auth/callback
mobilidade-passageiro-teste://auth/reset
mobilidade-motorista-teste://auth/callback
mobilidade-motorista-teste://auth/reset
mobilidade-passageiro://auth/callback
mobilidade-passageiro://auth/reset
mobilidade-motorista://auth/callback
mobilidade-motorista://auth/reset
```

O arquivo local `supabase/config.toml` já contém essas URLs; a configuração hospedada ainda exige essa atualização no painel. Login com e-mail já confirmado funciona sem um novo link; confirmação e recuperação nos novos apps dependem da lista de redirecionamentos.

## Notificações

O fluxo de novas corridas é ativado somente no aplicativo Motorista. Ele usa o mesmo projeto Expo do servidor push da etapa anterior, mas o identificador de aplicativo mudou. Cadastre o novo pacote de teste `com.mobilidade.levir.motorista.preview` no Firebase e configure sua credencial FCM V1 no Expo. Para iOS, configure APNs/assinatura para esse identificador de motorista.

`GOOGLE_SERVICES_JSON_DRIVER` seleciona o arquivo Firebase do motorista; o nome anterior `GOOGLE_SERVICES_JSON` também continua aceito para ele. O Passageiro só recebe um arquivo Firebase se `GOOGLE_SERVICES_JSON_PASSENGER` for definido. Isso evita incluir por engano a configuração do motorista no aplicativo passageiro. Credenciais efetivas e entrega push continuam pendentes de homologação conforme a etapa 5.

## Verificação

O APK do Motorista foi atualizado posteriormente com GPS em segundo plano na [etapa 7](etapa-7-gps-segundo-plano.md). A tabela abaixo registra os hashes da entrega inicial da separação; consulte a etapa 7 para o artefato mais recente do Motorista.

Validação em 19/11/2026: 47 testes automatizados aprovados, TypeScript e lint mobile sem erros. Os dois APKs Android ARM64 foram compilados com sucesso; assinatura, pacote nativo e configuração embarcada foram conferidos. Cada arquivo possui 31.313.803 bytes.

| Aplicativo | APK local | SHA-256 |
| --- | --- | --- |
| Passageiro | `artifacts/android/Mobilidade-passageiro-teste-arm64.apk` | `25EBF41F2EA586F591FC1237889DE9D9B3F46A1AC09B95A0FA184A3FFA8266D8` |
| Motorista | `artifacts/android/Mobilidade-motorista-teste-arm64.apk` | `683582099CCB887C4967BD3956F3A77FE8242557DFE2969B36F8DA799DDB2577` |

Testes cobrem identidades únicas por público/ambiente, perfis EAS, preservação do projeto Expo, rejeição de papéis incompatíveis e proteção contra compartilhar indevidamente a configuração Firebase. TypeScript e lint mobile são verificados antes da entrega.

Depois de instalar os dois APKs, entre com contas dos respectivos perfis. Confira uma solicitação no Passageiro e o aceite no Motorista, além do histórico e da carteira. Teste entrar com a conta errada e abrir links de confirmação/recuperação em cada aplicativo. Instalação e revisão visual nos aparelhos ainda precisam ser confirmadas pelo usuário.

Referências: [variantes Expo](https://docs.expo.dev/build-reference/variants/) e [rotas protegidas](https://docs.expo.dev/router/advanced/protected/).
