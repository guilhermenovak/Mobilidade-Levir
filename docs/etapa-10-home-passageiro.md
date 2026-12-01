# Etapa 10 — Home e escolha de trajeto do Passageiro

Home de espera sem mapa, com linguagem visual mais simples: fundo branco, tipografia maior, busca principal, cartão de corrida, destinos recentes e navegação Início/Atividade/Conta. Destinos recentes vêm somente das viagens da própria conta; não há atalhos fictícios para endereços salvos ou categorias adicionais.

## Jornada

1. **Para onde vamos?** abre o planejador com partida e destino editáveis na mesma tela, dentro de um painel deslizante.
2. Ambos os campos buscam endereços no próprio painel, com sugestões após uma pausa na digitação. Não abrem mais um modal separado para cada endereço. Escolher um resultado fornece as coordenadas válidas; digitar sem selecionar não habilita a corrida.
3. O motorista não participa dessa seleção. O passageiro pode escolher a partida pelo GPS, mediante permissão, ou digitá-la.
4. Arrastar a alça para baixo revela o mapa; para cima, expande os endereços. Tocar na alça e as ações de acessibilidade também alternam as posições. Há três paradas: edição, resumo e mapa ampliado.
5. Após selecionar partida e destino distintos, o painel recolhe para o resumo. O mapa enquadra os dois pontos e o traçado viário retornado pela cotação existente.
6. O resumo exibe a categoria Mobilidade, distância, duração e preço. **Confirmar corrida** usa a cotação do servidor e permanece desabilitado durante o cálculo, pedido, obtenção de GPS ou erro/expiração da cotação.
7. Tocar no resumo ou expandir o painel permite editar novamente. Uma alteração invalida a seleção/cotação anterior; respostas antigas da busca são abortadas/descartadas e o traçado antigo é removido enquanto o novo é calculado.

O mapa acompanha a área revelada pelo painel e reenquadra o percurso após o redimensionamento, mantendo seus controles e atribuição no espaço visível. A busca dispõe de rolagem e adaptação ao teclado. Voltar fecha o planejador e preserva as seleções da sessão.

As regras de preço, exclusividade de corrida e autorização continuam no servidor. Não há cobrança real ou integração nova nesta alteração. A tela do Motorista e o acompanhamento de uma corrida ativa preservam o fluxo anterior.

## Validação

62 testes automatizados aprovados, incluindo paradas/velocidade de arraste em diferentes alturas, separação dos destinos recentes e reenquadramento/limpeza do mapa. TypeScript e lint mobile passaram. Os bundles Android e iOS do Passageiro foram entregues pelo Metro com HTTP 200.

Esta alteração é JavaScript/estilos, disponível na prévia do Expo Go do Passageiro (porta 8081) após recarregar. Não foi gerado novo APK nesta etapa. Testes visuais e de toque em aparelho real, incluindo teclado, orientação e acessibilidade, ainda precisam ser confirmados.
