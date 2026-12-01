# Etapa 7 — GPS do motorista em segundo plano

**Atualização posterior:** a [etapa 8](etapa-8-documentos-motoristas.md) inclui o GPS desta etapa no APK com envio de documentos. O caminho estável do Motorista aponta para essa build mais recente; o arquivo com sufixo `gps` abaixo preserva o artefato original desta etapa.

## Entrega

O aplicativo Motorista envia a localização ao mesmo Supabase quando está minimizado ou com a tela bloqueada. Não depende do Firebase, das credenciais push nem da migração Realtime. Usa o RPC autenticado `update_driver_location` já instalado na etapa 1. A migração Realtime continua necessária para a atualização imediata dos demais aplicativos; sem ela, permanece a consulta periódica existente.

Ativação explícita na tela principal, após ficar disponível: **GPS em segundo plano → Ativar GPS em segundo plano**. O app explica o compartilhamento antes de solicitar as permissões. Motoristas pendentes/offline não podem ativar. O Passageiro não recebe permissão de localização em segundo plano.

No Android, um serviço de localização mostra aviso permanente. No iPhone, habilitamos o modo `location` e o indicador do sistema. O recurso exige permissão precisa e de segundo plano: **Permitir o tempo todo** no Android ou **Sempre** no iOS. Se a permissão for recusada, permanece disponível o GPS em primeiro plano e o botão de abrir os ajustes.

Desativar o recurso interrompe a tarefa. Ficar offline e sair da conta também encerram o rastreamento antes da alteração de sessão/disponibilidade. Ao recuperar o estado do servidor, motorista reprovado ou offline tem a tarefa encerrada. Cada lote em segundo plano também consulta essas condições antes de transmitir. Se houver perda de internet, a verificação aguarda uma leitura posterior e não envia coordenadas sem autorização confirmada.

## Funcionamento e limites

- TaskManager registrado fora de componentes React, importado pelo layout raiz; a execução não depende de a tela de corridas estar montada.
- Uma fila serializa início, parada e envio; parar invalida operações pendentes e aguarda a operação já em trânsito antes de concluir.
- Conta da sessão deve corresponder ao consentimento salvo. Usa o próprio Supabase Auth/RLS; não armazena chave administrativa nem copia tokens para a configuração da tarefa.
- O Keychain da conta Motorista e do consentimento permite acesso após o primeiro desbloqueio do aparelho, incluindo posteriores bloqueios de tela. Itens não migram para outro dispositivo. A ativação regrava a sessão existente para atualizar essa configuração no iOS.
- Precisão solicitada alta, intervalo Android/deferimento de referência de 10 segundos e distância de 15 metros. Os intervalos reais dependem do sistema e do movimento; não há garantia de atualização a cada 10 segundos.
- Publica apenas a leitura válida mais recente do lote, com precisão de até 100 metros, idade inferior a dois minutos e sem repetir ou retroceder timestamps. Limita envios a um por intervalo de 10 segundos de observação.
- Não mantém histórico de coordenadas nem fila persistente de trajeto. Depois de uma falha de rede, uma leitura nova tenta novamente. Apenas conta e último timestamp são armazenados localmente.
- Enquanto a tarefa nativa está ativa, o watcher de primeiro plano é suspenso para evitar envio duplicado.
- O recurso atua no modo Supabase, em build própria. Expo Go e demonstração local não validam esta tarefa.

**Minimizado/tela bloqueada não equivale a encerrado à força.** O sistema pode interromper a tarefa ao encerrar o app, reiniciar o telefone ou restringir bateria. No Android, o serviço está configurado para encerrar junto com o processo. No iOS, localização contínua não reinicia um app que o usuário encerrou. Ao reabrir, se a tarefa não estiver em execução, o usuário precisa ativá-la novamente. Não há reinício silencioso automático.

## Teste em aparelhos

1. Instale o novo APK do Motorista sobre a versão de teste anterior. A conta e o pacote continuam os mesmos. A configuração iOS está preparada, mas requer build assinada na conta Apple/EAS.
2. Entre com motorista aprovado e fique disponível usando sua localização real.
3. Ative o GPS em segundo plano e autorize localização precisa e acesso sempre. Confira o aviso do serviço no Android.
4. Abra Passageiro em outro aparelho ou o painel web para observar a posição autorizada. Faça uma corrida completa e confira o marcador com o Motorista minimizado e a tela bloqueada. Uma pessoa deve observar os aparelhos enquanto outra conduz.
5. Abra perfil/carteira do Motorista e confira que o rastreamento continua. Ele não depende mais da tela inicial.
6. Fique offline, desative o GPS e saia da conta em testes separados: o aviso do serviço deve sumir e novos movimentos não devem alterar a localização enviada pelo recurso.
7. Teste retirada de permissão, localização aproximada, perda/retorno de rede, reprovação administrativa e troca de conta. Ao reconectar, não deve haver reprodução do caminho antigo.
8. Encerre o app e reabra: confirme o estado mostrado antes de reativar. Teste consumo de bateria e frequência real em aparelhos Android/iPhone representativos.

Push com app fechado continua sendo uma etapa independente e aguarda FCM/APNs. Esta entrega não valida sua entrega.

## Validação local

APK Android ARM64 gerado e assinado para teste: `artifacts/android/Mobilidade-motorista-gps-teste-arm64.apk` (também disponível no caminho estável `Mobilidade-motorista-teste-arm64.apk`), pacote `com.mobilidade.levir.motorista.preview`, 31.362.615 bytes. SHA-256: `644C0F39E235B62C6E580C1517B46E5EB57BE9EF365EAD15BF668C390756859E`. A assinatura, o perfil Motorista embarcado e as permissões de localização/serviço do manifesto foram verificados. Build nativo concluído em 8min21s.

54 testes automatizados aprovados, TypeScript e lint mobile sem erros. A suíte inclui isolamento por conta, consentimento, motorista offline/reprovado, descarte de leituras inválidas/antigas, coalescência de lotes, recuperação de rede, cancelamento durante operações assíncronas e limpeza após falhas. Esses testes usam adaptadores controlados e não substituem o teste do GPS real em aparelhos.

A introspecção dos plugins Expo confirmou `UIBackgroundModes: location` e a descrição de permissão Sempre apenas no Motorista; confirmou também `ACCESS_BACKGROUND_LOCATION` e `FOREGROUND_SERVICE_LOCATION` no Android do Motorista, ausentes no Passageiro. Não havia aparelhos conectados via ADB durante a entrega. iOS ainda requer geração assinada e teste em aparelho.

Referências: [Expo Location SDK 58](https://docs.expo.dev/versions/v58.0.0/sdk/location/), [TaskManager SDK 58](https://docs.expo.dev/versions/v58.0.0/sdk/task-manager/) e [SecureStore SDK 58](https://docs.expo.dev/versions/v58.0.0/sdk/securestore/).
