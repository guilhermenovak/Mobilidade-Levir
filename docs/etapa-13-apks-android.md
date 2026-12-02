# Etapa 13 — APKs Android atualizados

## Emulador x86_64 — abertura validada em 02/12/2026

Após corrigir o WorkManager, o APK ARM64 revelou outra falha no emulador x86_64: `couldn't find DSO to load: libreactnative.so`. A biblioteca existia em `lib/arm64-v8a`, mas o carregador procurava a versão x86_64. A instalação de um APK ARM64 ser aceita pelo emulador não garante que suas bibliotecas funcionem por tradução.

O script `scripts/build-mobile-android.ps1` agora aceita `-Architecture arm64-v8a` (padrão, para celulares ARM64) ou `-Architecture x86_64` (para este emulador), verifica a arquitetura no APK e separa os nomes de saída. O parâmetro utiliza a propriedade oficial [`reactNativeArchitectures`](https://reactnative.dev/docs/build-speed).

| App | APK para o emulador em `artifacts/android` | Bytes | SHA-256 |
| --- | --- | --- | --- |
| Passageiro | `Mobilidade-passageiro-2026-12-02-x86_64.apk` | 32.086.692 | `19927E118ADDE03BB7D9E466FBBAEBAE81DB0D51C5FA01B6F15C4C0F22E8BBA1` |
| Motorista | `Mobilidade-motorista-2026-12-02-x86_64.apk` | 32.086.884 | `FABCE36956EEC84D69B56E72979A33162F81BBEFC3E97DDF6408B847A887A934` |

Ambos foram instalados por atualização e abertos visualmente no `Pixel_9_Pro_XL`, `emulator-5554`. As telas exibiram, respectivamente, **Mobilidade Passageiro** e **Mobilidade Motorista**, com formulário de entrada. Os processos permaneceram ativos (PIDs observados 19322 e 19863), sem registros no buffer de crash para essas execuções. O Passageiro permaneceu aberto enquanto o Motorista compilava. A assinatura continua a mesma da versão anterior. Os builds x86_64 concluíram em 10min19s e 11min31s; TypeScript, lint e os 11 testes de configuração/mobile passaram.

Essa validação cobre instalação e abertura até a tela de login. Login, navegação autenticada, corridas, documentos, GPS e notificações não foram exercitados nesta verificação. Os APKs `*-arm64.apk` abaixo continuam separados para aparelhos ARM64; use os arquivos **x86_64** neste emulador.

Para reproduzir, execute os comandos abaixo sequencialmente:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/build-mobile-android.ps1 -Role passenger -Architecture x86_64
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/build-mobile-android.ps1 -Role driver -Architecture x86_64
```

## Correção de inicialização — 02/12/2026

Os APKs de 26/11 encerravam antes do React Native carregar. O log de ambos os pacotes no emulador `emulator-5554` registrou `Unable to get provider androidx.startup.InitializationProvider`, causado por `Failed to create an instance of class androidx.work.impl.WorkDatabase.canonicalName`.

A inspeção do DEX do Passageiro antigo confirmou que `WorkDatabase_Impl` não tinha construtor. Foi adicionado `expo-build-properties` na versão compatível com o SDK 58 e regras `extraProguardRules` em `apps/mobile/app.json` para preservar os construtores de subclasses de `RoomDatabase` e `InputMerger`. A configuração vale para os dois apps e permanece reproduzível pelo prebuild, sem editar arquivos Android gerados. Esse comportamento está descrito no [relato do projeto Expo](https://github.com/expo/expo/issues/51337).

| App | Arquivo corrigido em `artifacts/android` | Bytes | SHA-256 |
| --- | --- | --- | --- |
| Passageiro | `Mobilidade-passageiro-2026-12-02-arm64.apk` | 31.494.167 | `AD4F3BC083ABC0D8A32C340D003EE34540B888356B891D49BB6D2F9CEF01F8B8` |
| Motorista | `Mobilidade-motorista-2026-12-02-arm64.apk` | 31.494.359 | `57E3A832A4A6E494F93862EDE1755CFCACC4DC36FF7D80BF3705B2D41AA7BBDE` |

As cópias `*-teste-arm64.apk` também estão atualizadas. Builds concluídos em 9min59s e 9min16s, respectivamente. TypeScript, lint e os 11 testes de configuração/mobile passaram. O DEX do novo Passageiro contém o construtor público `WorkDatabase_Impl()`, ausente no APK antigo; o relatório R8 do Motorista confirma a preservação desse construtor e dos construtores dos dois `InputMerger`.

Ambos foram instalados por atualização (`adb install -r`) no emulador conectado, com resultado `Success`. O certificado SHA-256 permanece `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`. O emulador informa suporte a `x86_64,arm64-v8a`, permitindo instalar esses APKs ARM64. A abertura e a navegação após a atualização ainda precisam ser conferidas: o usuário interrompeu o controle visual do emulador pela tecla Esc antes dessa verificação. Instalação bem-sucedida e inspeção do DEX não equivalem a um teste funcional completo.

Os arquivos de 26/11 abaixo são históricos e não devem ser usados para testar a correção.

## Artefatos de 26/11/2026

| App | Arquivo em `artifacts/android` | Bytes | SHA-256 |
| --- | --- | --- | --- |
| Passageiro | `Mobilidade-passageiro-2026-11-26-arm64.apk` | 31.461.231 | `F337782D881C393BD5A64C2DAE9C87164D6BF915E3D20B8FC1A1BE65B618C120` |
| Motorista | `Mobilidade-motorista-2026-11-26-arm64.apk` | 31.461.423 | `81622A960BAE79CD48293E9D0A0B167AFE2586598BD5E8C71B304BD6D9713012` |

As cópias estáveis `Mobilidade-passageiro-teste-arm64.apk` e `Mobilidade-motorista-teste-arm64.apk` também foram atualizadas. Os dois builds nativos concluíram com sucesso (Passageiro 8min18s; Motorista 8min52s). Assinaturas, nomes, pacotes e perfis embarcados foram conferidos; ambos estão no ambiente `preview`, sem mistura com TestFlight. Os certificados coincidem com os APKs anteriores: SHA-256 `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`.

Passageiro sem permissão de localização em segundo plano; Motorista com `ACCESS_BACKGROUND_LOCATION` e `FOREGROUND_SERVICE_LOCATION` presentes. Os arquivos são ARM64, com Android mínimo API 24. TypeScript/lint e os 11 testes de configuração/mobile passaram antes das compilações. Instalação e uso real em aparelhos não foram executados nesta entrega.

Builds locais de teste ARM64, com os novos layouts do Passageiro e do Motorista. A home e os painéis de mapa das etapas 10/11, documentos e GPS da versão Motorista estão incluídos no código compilado. Push continua dependendo de FCM e da ativação do servidor; gerar o APK não configura sua entrega.

## Instalação

Copie o APK correspondente para o telefone Android e abra o arquivo, autorizando a instalação pelo aplicativo usado na transferência quando o sistema solicitar. As versões Passageiro e Motorista usam pacotes distintos e podem coexistir. O app acessa o Supabase pela internet e dispensa Expo Go e servidor de desenvolvimento no computador.

Os pacotes de teste permanecem `com.mobilidade.levir.passageiro.preview` e `com.mobilidade.levir.motorista.preview`. Use contas dos respectivos perfis. As assinaturas foram comparadas e coincidem com as versões anteriores, permitindo sua atualização.

## Reprodução

Na raiz, execute sequencialmente:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/build-mobile-android.ps1 -Role passenger
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/build-mobile-android.ps1 -Role driver
```

O script força o público e o ambiente preview, incluindo `EXPO_PUBLIC_DISTRIBUTION_TARGET=preview` e o perfil EAS correspondente. Assim, uma sessão anterior de preparação TestFlight não contamina a configuração Android. Todas as variáveis alteradas pelo script são restauradas ao terminar.

O prebuild gera o projeto Android a partir da configuração Expo. A compilação compartilha a pasta nativa e o caminho temporário `M:`, então os dois comandos não devem rodar simultaneamente. Os artefatos são copiados para `artifacts/android` antes da próxima geração nativa.

O script verifica a assinatura, o pacote nativo e o perfil embarcado antes de copiar cada arquivo. Testes de interface/GPS em aparelhos reais continuam necessários após instalar. As ativações de Supabase/Storage/Realtime e as credenciais push mantêm as pendências já documentadas em cada etapa.
