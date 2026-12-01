# Etapa 3 — Aplicativo Android de teste

## Implementado

O aplicativo Expo/React Native compartilha autenticação e dados com o Supabase da web. Inclui login por e-mail, sessão persistida no armazenamento seguro, escolha de origem/destino pela busca Google, origem por GPS, mapa com marcadores e o fluxo existente de corridas.

A busca é acionada pelo botão, limita os resultados e cancela consultas antigas. Mudar os endereços invalida a estimativa anterior. A solicitação exige coordenadas selecionadas e distância mínima entre os pontos. Motoristas usam o GPS real ao ficar disponíveis. A atualização de posição funciona enquanto estiverem online e com a tela de corridas aberta; sair da tela ou ficar offline encerra o acompanhamento.

Somente o mapa usa uma WebView com Maps JavaScript API, compatível com a Demo Key de prototipação. Autenticação, busca, GPS e ações continuam em componentes nativos. A WebView recebe apenas a chave pública Google e os pontos do mapa; não recebe tokens Supabase. Não usa o Maps SDK Android com a Demo Key.

A build original desta etapa usa distância, duração e preço aproximados. O APK atualizado e o cálculo pelas ruas estão descritos na [Etapa 4 — Rotas](etapa-4-rotas.md), com nova ativação SQL necessária. Pagamentos permanecem simulados. A Demo Key tem limites próprios e não serve para lançamento nas lojas. Não há mudança automática para serviços pagos quando a cota acaba.

## Configuração

Na raiz:

```powershell
npm.cmd run mobile:config
```

O script sincroniza apenas as variáveis públicas necessárias de `.env` para `apps/mobile/.env`, ambos ignorados pelo Git. Não copia chaves administrativas nem senhas. As variáveis `EXPO_PUBLIC_*` são incluídas na compilação; alterações exigem nova build standalone.

No modo Supabase, o APK usa a internet diretamente e dispensa servidor local e Metro. Para criar uma conta pelo app ou recuperar senha, confira no Supabase **Authentication → URL Configuration → Redirect URLs**:

```text
mobilidade://auth/callback
mobilidade://auth/reset
```

Contas já confirmadas na web podem entrar com as mesmas credenciais. Administradores gerenciam a operação pelo painel web; para validar solicitação/aceite, use contas separadas de passageiro e motorista aprovado.

## Build e distribuição

`app.config.js` define a variante padrão **Mobilidade Teste**, pacote `com.mobilidade.levir.preview`. O perfil `preview` em `eas.json` gera APK interno; `production` prepara AAB e rejeita configuração Demo Key. Os identificadores definitivos e a assinatura de produção devem ser definidos antes da primeira publicação.

Uma conta Expo ainda não foi criada nem vinculada. O build local Android foi concluído com Java 17 e o SDK Android deste computador, usando os arquivos nativos gerados por `expo prebuild`. Esses arquivos são ignorados pelo Git e não devem ser editados manualmente.

Com Java/SDK configurados e a unidade `M:` livre, na raiz do projeto:

```powershell
$projectRoot = (Get-Location).Path
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
$env:GRADLE_USER_HOME = Join-Path $projectRoot '.gradle-cache'
# JAVA_HOME deve apontar para o JDK 17 instalado.
Push-Location apps/mobile
npx.cmd expo prebuild --platform android --no-install
Pop-Location
subst M: $projectRoot
try {
  Push-Location 'M:\apps\mobile\android'
  .\gradlew.bat assembleRelease --no-daemon --max-workers=2 '-Dorg.gradle.jvmargs=-Xmx2048m -XX:MaxMetaspaceSize=512m' '-PreactNativeArchitectures=arm64-v8a' '-Pandroid.cmakeVersion=4.1.0' '-Pexpo.android.cmakeObjectPathMax=240'
} finally {
  Pop-Location
  subst M: /D
}
```

Neste Windows, o suporte global a caminhos longos está desligado. O Expo SDK 58 usa limite CMake de 1024 por padrão, o que causou falha no Ninja ao criar diretórios. A opção `expo.android.cmakeObjectPathMax=240`, presente no plugin Expo instalado, pede ao CMake para encurtar os nomes gerados. O CMake 4.1.0 já estava instalado no SDK local. Não foi alterado o registro do Windows. A compilação também usa um mapeamento temporário `M:` da raiz do projeto para encurtar o caminho do aplicativo.

Essa build local usa a assinatura de desenvolvimento gerada pelo template: destina-se somente a instalação manual para testes, não à Play Store. A arquitetura selecionada é ARM64, Android 7.0 ou superior. O arquivo final esperado é `apps/mobile/android/app/build/outputs/apk/release/app-release.apk`.

O APK verificado foi copiado para `artifacts/android/Mobilidade-teste-arm64.apk` (30.874.458 bytes). SHA-256: `5b3c219238a7c775b675574f286131731edef454a80e4fba9beb115af0451174`.

Transfira esse arquivo ao celular Android e abra-o pelo gerenciador de arquivos. Se solicitado, permita a instalação por esse aplicativo de origem. Entre com uma conta já confirmada no Supabase e teste o fluxo. A build precisa de internet, mas dispensa conta Expo e computador ligado.

Para usar EAS posteriormente, crie a conta em [expo.dev/signup](https://expo.dev/signup), execute `npx.cmd eas-cli@latest login` e `npx.cmd eas-cli@latest init` em `apps/mobile`. Configure as variáveis públicas no ambiente `preview` do Expo e execute `npx.cmd eas-cli@latest build --platform android --profile preview`. A integração EAS ainda não foi executada nesta conta.

## Validação

- 35 testes automatizados aprovados, incluindo busca, cancelamento, limites de cota, coordenadas, proteção da ponte do mapa e separação de configuração de teste/produção.
- TypeScript e lint mobile aprovados.
- Exportação do bundle Android gerada em `apps/mobile/dist`.
- Busca real de um local público via Places confirmada com endereço e coordenadas, sem imprimir credenciais.
- Build Android `assembleRelease` concluído; assinatura verificada com `apksigner`; pacote, atividade inicial, Android mínimo e ABI conferidos com `aapt`.
- Instalação e validação visual em celular ainda pendentes. O teste de conectividade não substitui a verificação do mapa dentro do Android.

No aparelho, validar login, seleção de dois endereços, marcadores, troca do destino, GPS permitido/negado, solicitação, aceite por outro usuário, conclusão e histórico. Conferir o comportamento ao negar rede e ao atingir limites do Google. A operação com a tela fechada ainda não é suportada.

Antes de distribuição pública, também será necessário substituir a Demo Key, revisar retenção dos dados de lugares conforme as políticas Google, atualizar as dependências de build com avisos de auditoria e validar as exigências de privacidade das lojas.

Referências: [Expo SDK 58](https://docs.expo.dev/versions/v58.0.0/), [APK interno com EAS](https://docs.expo.dev/build-reference/apk/), [configuração EAS](https://docs.expo.dev/build/eas-json/) e [políticas Places](https://developers.google.com/maps/documentation/places/web-service/policies).
