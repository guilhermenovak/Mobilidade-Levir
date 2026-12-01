# Etapa 13 — APKs Android atualizados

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
