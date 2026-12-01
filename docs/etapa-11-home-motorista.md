# Etapa 11 — Home do Motorista no padrão do Passageiro

Os dois aplicativos compartilham estilos em `mobility-styles.ts` e o comportamento do painel de mapa em `useMapSheet.ts`. Fundo branco, tipografia, cabeçalho, avatar, cartões, botões, navegação inferior e alça deslizante seguem a mesma linguagem visual.

## Home

- Sem mapa na tela inicial. Disponibilidade e identificação do Motorista ficam em destaque.
- Motorista aprovado pode ficar disponível/offline pelo cartão principal, usando os mesmos callbacks de disponibilidade e GPS existentes.
- Cadastro pendente mostra acesso aos documentos no perfil e mantém os bloqueios de operação.
- Corrida ativa aparece em cartão próprio com status, destino, valor bruto simulado e acesso ao acompanhamento.
- **Chamadas próximas** abre o mapa com painel de ofertas. A contagem vem do estado autorizado recebido do servidor, sem fabricar chamadas.
- Resumo apresenta saldo líquido simulado acumulado e quantidade de viagens concluídas da própria conta.
- Atalhos levam à carteira, ao perfil/documentos e às preferências de localização e avisos. As preferências são expansíveis para reduzir o volume de controles na home.
- GPS em primeiro plano, GPS em segundo plano e push preservam os módulos e limitações anteriores. Fechar o painel de mapa não muda a disponibilidade; navegar para outra rota mantém o comportamento anterior do watcher em primeiro plano.

## Mapa e operação

O painel tem as mesmas três paradas do Passageiro: expandido, resumo e mapa ampliado. Arrastar/tocar na alça ou usar ações de acessibilidade alterna as posições. O mapa acompanha a área revelada e conserva sua atribuição no espaço visível.

Ofertas exibem partida, destino, distância, duração e valor bruto. Tocar no cartão seleciona os pontos no mapa. O aceite só é habilitado para motorista aprovado, online e sem viagem ativa; a autorização definitiva e o bloqueio contra aceite simultâneo continuam no servidor.

Após o aceite, o painel mostra o passageiro e seu contato autorizado, o percurso da corrida e as ações sequenciais: **Cheguei ao local → Iniciar corrida → Finalizar corrida**. O cancelamento é oferecido antes do início, com confirmação na interface. O traçado protegido é consultado apenas depois do aceite, mantendo a autorização existente do RPC de rotas. Não há nova rota estimada do motorista até o embarque.

Finalizar/cancelar com sucesso fecha o acompanhamento e recupera a home. Erros de aceite, rota e transição permanecem visíveis. Nenhuma regra financeira, migração ou permissão de banco foi alterada nesta etapa.

## Validação

65 testes automatizados aprovados, incluindo isolamento do resumo por motorista, bloqueios de aceite e sequência de ações. TypeScript e lint mobile passaram. Os quatro bundles (Passageiro/Motorista × Android/iOS) foram entregues pelo Metro com HTTP 200 após a extração dos estilos e do painel compartilhados.

A atualização é de JavaScript/estilos, disponível ao recarregar o Expo Go do Motorista na porta 8082. Não foi gerado novo APK. Validação visual e de toque em aparelho real, incluindo chamadas simultâneas, gestos e ciclo completo da corrida com outro telefone, continua pendente.
