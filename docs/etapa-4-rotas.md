# Etapa 4 — Rotas pelas ruas e preço por trajeto

## Entrega e ativação

Web e mobile estão preparados para desenhar o percurso de carro retornado pelo Google Compute Routes e calcular a tarifa pela distância desse percurso. O usuário confirmou a execução da migração `202611170002_routes.sql` no SQL Editor. A verificação remota confirmou a presença do RPC `ride_route` e a recusa de acesso anônimo (`401` / `42501`). A chave de teste respondeu com sucesso ao Compute Routes; não foi ativado faturamento Google. O usuário confirmou o funcionamento das rotas e do preço na interface web. O teste no aplicativo mobile e a validação completa do ciclo de corrida com valor preservado continuam pendentes.

Na raiz, `node --env-file=.env scripts/prepare-routes-activation.mjs` gera `supabase/activate-routes.local.sql`, com a migração, configuração Google e limpeza diária das cotações. O arquivo local é ignorado pelo Git e não deve ser compartilhado. Ele usa a Demo Key já configurada; no modo padrão, exige `GOOGLE_ROUTES_SERVER_KEY` separado da chave de navegador. Não exige senha do banco nem chave administrativa do Supabase no aplicativo.

Procedimento de ativação (já executado neste projeto; não repetir):

1. Abra `supabase/activate-routes.local.sql` no editor e copie todo o conteúdo.
2. Abra o **SQL Editor** do projeto `lbnhdywuzmydecaotcxh` no Supabase, usando o papel administrativo padrão `postgres`.
3. Execute o conteúdo **uma única vez**, depois da migração 001 já instalada. O script não recria usuários nem apaga corridas; tudo está em uma transação.
4. Confira a mensagem final de ativação. Se ocorrer erro, informe a mensagem antes de repetir ou alterar o script.
5. Atualize a web com **Ctrl + F5** e instale o novo APK de rotas. O APK anterior usa a assinatura antiga de solicitação e não consegue criar novas corridas após esta migração.

O SQL Editor pode sinalizar alterações potencialmente destrutivas porque o script altera a estrutura de `rides` e remove cotações temporárias antigas. A limpeza se limita a `private.route_quotes`; não remove usuários, corridas nem lançamentos financeiros. As duas tabelas auxiliares privadas têm RLS explicitamente habilitada e acesso direto revogado para clientes. Se aparecer a confirmação oferecendo ativar RLS, use **Run and enable RLS** com o conteúdo atualizado.

O código original da migração, sem a chave, está versionável em `supabase/migrations/202611170002_routes.sql`. Ao provisionar outro ambiente por CLI, aplique também a configuração privada de chave e `supabase/routes-maintenance.sql`.

## Como funciona

- `quote_ride` autentica o passageiro e consulta o Google no servidor PostgreSQL pela extensão `http`, no endereço fixo da Routes API. O app não pode escolher o servidor de consulta nem informar distância ou preço confiáveis.
- A resposta inclui distância pelas ruas, duração prevista sem trânsito em tempo real e a linha do percurso. Não oferece navegação curva a curva nem mudança automática de tarifa durante a viagem.
- A tarifa mantém a regra provisória: **R$ 5,00 + R$ 2,50/km**, mínimo **R$ 12,00**. Usa os metros completos antes de arredondar para centavos; o tempo não acrescenta taxa. A interface mostra quilômetros com duas casas e minutos arredondados para cima.
- A cotação pertence ao passageiro e à origem/destino exatos, vale por cinco minutos e só pode ser consumida uma vez. A corrida conserva o valor cotado mesmo se outra consulta ao Google mudar depois. O banco rejeita cotação expirada, usada, de outra conta ou com endereços alterados.
- Ao trocar os endereços ou recalcular, a interface invalida o preço anterior. Após expirar, exige recálculo. Cotações já vinculadas a uma corrida não voltam a habilitar outra solicitação.
- O desenho da rota de uma corrida ativa só é retornado aos participantes e ao administrador. Não há consulta Google a cada atualização do GPS ou a cada polling do estado.
- Consultas idênticas do mesmo passageiro reutilizam a cotação válida. Há limite de 30 cotações bem-sucedidas por hora por passageiro e limites provisórios de 100 m a 1.000 km para o percurso. Falha, ausência de rota ou esgotamento de cota exibe erro, sem substituir o trajeto por linha reta.
- A limpeza diária via `pg_cron` remove as cotações/linhas temporárias com mais de um dia; a leitura de geometria também limita a idade a um dia. Valores comerciais já registrados nas corridas são preservados. Antes do lançamento público, revisar o tratamento dos dados Google conforme os termos aplicáveis.

O uso da chamada HTTP síncrona, limitada a sete segundos, simplifica este MVP e dispensa um servidor Node ligado para o APK. Para escala, avaliar mover a consulta externa para uma Edge Function com a mesma validação de cotação. A Demo Key segue exclusiva para protótipos. Nenhum pagamento real foi ativado.

## Validação

APK atualizado: `artifacts/android/Mobilidade-rotas-teste-arm64.apk` (30.880.182 bytes), assinatura de desenvolvimento verificada, pacote `com.mobilidade.levir.preview`, ARM64 / Android 7 ou superior. SHA-256: `348ad147e0cdaded89e66ee8453f9c97b2e6b050b8b907dc772d4dfdc360f469`. Pode substituir a build de teste anterior com a mesma assinatura; essa versão ainda exige instalação manual.

- Google real: trajeto de teste Sé → MASP respondeu HTTP 200, 3.453 metros, 463 segundos e 67 pontos de geometria. Pela tarifa atual, **R$ 13,63**, com apresentação de **3,45 km / cerca de 8 minutos**. Esse resultado pode mudar quando a consulta for repetida.
- 39 testes automatizados aprovados. Os novos testes executam as migrações PostgreSQL e substituem somente o transporte HTTP nativo por respostas controladas: preço, mínimo, reutilização, expiração, mudança de endereço, replay, isolamento entre contas, acesso à geometria, erros Google e limite horário.
- Compilação web, TypeScript e lint mobile aprovados. A extensão HTTP e o cron precisam ser homologados no Supabase hospedado; o teste local não executa essas extensões nativas.
- O código das linhas foi integrado ao mapa web e ao mapa isolado do mobile. O usuário confirmou o funcionamento na web; a validação visual em aparelho mobile continua pendente.
- Após o usuário confirmar a execução, a verificação remota passou: `ride_route` instalado e acesso anônimo recusado com `401` / `42501`. Isso confirma a instalação e a proteção do RPC, mas não substitui o teste autenticado de cotação nem verifica a execução do cron. Não foi feita nenhuma mudança administrativa remota pelo agente.

Diagnósticos na raiz:

```powershell
node --env-file=.env scripts/check-google-routes.mjs
node --env-file=.env scripts/check-routes-activation.mjs
```

O primeiro consulta um trajeto público usando a Demo Key. O segundo verifica se o novo RPC existe e recusa acesso anônimo; não confirma cálculo autenticado nem execução do cron.

Depois de ativar, entre como passageiro, selecione dois endereços, confira o traçado e solicite a corrida. Verifique se o valor permanece igual após o aceite. Teste também troca de destino e cotação expirada. Como motorista aprovado, aceite e confira o percurso da corrida ativa. Confira a rotina `mobilidade-route-quotes-cleanup` no painel Cron do Supabase.

Referências: [Compute Routes](https://developers.google.com/maps/documentation/routes/compute_route_directions), [Demo Key](https://developers.google.com/maps/demo-key), [HTTP no Supabase](https://supabase.com/docs/guides/database/extensions/http), [Cron](https://supabase.com/docs/guides/cron/quickstart), [políticas Routes](https://developers.google.com/maps/documentation/routes/policies).
