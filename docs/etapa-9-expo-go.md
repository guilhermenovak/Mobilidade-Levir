# Etapa 9 — Prévia no Expo Go

Os dois aplicativos podem ser abertos no Expo Go compatível com SDK 58 por servidores de desenvolvimento separados. O Supabase continua sendo o backend. Esta modalidade precisa do computador e dos servidores ligados; não é uma distribuição autônoma ou publicação em loja.

## Iniciar

Na raiz, faça o login oficial, se necessário:

```powershell
npm.cmd run mobile:expo:login
```

O navegador pede autenticação e autoriza a CLI. No iPhone, entre no Expo Go com essa mesma conta. Não compartilhe senha nem token. A sessão CLI foi autenticada nesta entrega.

Em dois terminais, inicie **primeiro um aplicativo e aguarde aparecer seu QR code antes de iniciar o outro**. Isso evita concorrência durante a atualização automática do `tsconfig.json` pelo Expo.

```powershell
npm.cmd run mobile:go:passageiro
```

```powershell
npm.cmd run mobile:go:motorista
```

Passageiro usa a porta 8081 e Motorista usa 8082, ambos com `--go`. Conecte telefone e computador ao mesmo Wi-Fi. No Android, use o leitor de QR do Expo Go; no iPhone, a câmera. Cada servidor fornece seu próprio `extra.appRole` no manifest. As chaves locais de sessão continuam separadas por perfil; use contas distintas para passageiro e motorista.

Na entrega, os endereços foram `exp://192.168.100.177:8081` e `exp://192.168.100.177:8082`. O IP pode mudar. Os QR codes de conveniência ficam em `artifacts/expo-go/index.html`, `passageiro.png` e `motorista.png`.

Para regenerar os arquivos após mudar de rede, use o IP mostrado no terminal do Expo:

```powershell
node scripts/expo-go-qr.mjs NOVO_IP
```

O gerador confere os perfis nos dois servidores antes de gerar as imagens. Use os QR codes atuais do terminal caso não queira regenerar os arquivos. A prévia deixa de funcionar se parar o Metro, desligar/suspender o computador ou mudar de rede. Não é necessário deixar a API Node ligada no modo Supabase.

## O que testar

Login com contas de e-mail já confirmadas, perfil, mapas/busca, GPS em primeiro plano, cotação e ciclo da corrida, carteira demonstrativa, WhatsApp e envio documental após ativação da etapa 8. Aprovação de documentos continua no painel web. A abertura e os fluxos reais no telefone ainda precisam ser confirmados.

GPS em segundo plano e notificações push remotas exigem build própria. Seus módulos já recusam ativação no Expo Go. As permissões nativas, assinatura e configurações Firebase/APNs dos APKs/IPA não são instaladas dentro do Expo Go. Use o APK atualizado do Motorista ou uma build iOS assinada para esses testes.

Links de confirmação/recuperação usam os esquemas próprios dos aplicativos e devem ser homologados na build instalada. Para esta prévia, comece com contas já confirmadas. Não adicione redirecionamentos amplos do Expo Go no Supabase; eles não têm a estabilidade dos esquemas das builds próprias.

## Diagnóstico

Validação em 25/11/2026: login CLI confirmado; dependências compatíveis pelo `expo install --check`; TypeScript e lint sem erros. Os manifests nas portas 8081/8082 retornaram HTTP 200 com Passageiro/Motorista corretos e SDK 58. Os quatro bundles (dois perfis × Android/iOS) retornaram HTTP 200, com cerca de 8 MB cada. Esses checks confirmam a geração/entrega pelo Metro, sem executar as telas nativas em um aparelho.

Se o QR não conectar, confira a mesma rede, os processos Metro ativos, o endereço atual e se a rede permite comunicação entre dispositivos. Redes corporativas e de visitantes podem bloquear o acesso. Um túnel pode ser configurado depois se a rede local não permitir conexão; esta entrega usa LAN e não abriu um túnel público.

Referências: [iniciar e escanear o QR](https://docs.expo.dev/get-started/start-developing/), [Expo CLI](https://docs.expo.dev/more/expo-cli/) e [limites dos links no Expo Go](https://docs.expo.dev/versions/v58.0.0/sdk/linking/).
