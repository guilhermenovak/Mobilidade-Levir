# Etapa 2 — mapas e endereços

## Estado desta entrega

A primeira parte da etapa 2 está implementada **na web**. A opção escolhida é a **Maps Demo Key gratuita para testes**, sem cadastrar faturamento. O usuário forneceu a chave, que foi configurada no `.env` local ignorado pelo Git. O servidor foi reiniciado com `maps.enabled=true` e `keyMode=demo`. O SDK respondeu HTTP 200, e uma consulta de teste ao Places Text Search solicitando somente IDs retornou HTTP 200 e um resultado. Isso confirma acesso a esses endpoints, não a renderização nem o funcionamento completo do widget de busca. O Supabase e o fluxo de corridas permanecem ativos.

A revisão visual fica pendente: o acesso automático ao navegador estava indisponível nesta sessão. Atualize `http://127.0.0.1:3001` com Ctrl + F5 e confira o mapa no painel. Teste a busca de origem/destino em uma conta de passageiro separada. O administrador continua na tela de gestão.

O usuário confirmou o login por e-mail e mostrou o painel administrativo funcionando após promover sua conta. A recuperação de senha, entrega por SMTP e o SMS ainda precisam de homologação própria; esta implementação não os declara concluídos.

### Incluído

- Google Maps no painel administrativo e nas telas web de passageiro/motorista.
- Marcadores de origem, destino e motoristas com coordenadas válidas. Posições ausentes são ignoradas; o mapa não inventa uma posição para esses usuários.
- Busca de endereços limitada ao Brasil e em português. No modo gratuito, usa BasicPlaceAutocompleteElement do Places UI Kit e o Place recebido no evento de seleção. Não há fallback automático para o widget padrão. O modo padrão continua separado e usa PlaceAutocompleteElement.
- Origem pelo GPS, acionada por um botão do passageiro. Não há consulta automática à localização ao abrir o painel.
- O motorista web envia uma leitura real do GPS ao ficar disponível quando o Maps está ativado. A atualização posterior do GPS na web permanece manual. O painel recebe os dados por consultas a cada dois segundos; isso não é rastreamento em segundo plano.
- Seleção incompleta, falha de resolução ou edição de um endereço invalida a seleção e impede pedir a corrida com uma estimativa de outro trajeto.
- Bloqueio de destinos a menos de 100 metros da origem, em alinhamento com a validação existente no backend.
- Tratamento de falhas de carregamento, autorização e timeout do Google. Quando uma chave está configurada mas o Google falha, aparece um erro de mapa; não é apresentado um mapa fictício como se fosse real.
- Sem chave, a aplicação usa os locais predefinidos e identifica o mapa ilustrativo e a configuração pendente.

### Próxima parte

O percurso pelas ruas, duração viária e tarifa pela distância foram implementados posteriormente na [Etapa 4 — Rotas](etapa-4-rotas.md). A nova migração precisa ser ativada no Supabase para substituir a estimativa anterior. Pagamentos continuam simulados.

Busca livre no mobile, chaves nativas Android/iOS, builds próprias e GPS em segundo plano também não foram alterados nesta parte.

## Opção escolhida — Maps Demo Key gratuita

1. Abra a [página oficial da Maps Demo Key](https://developers.google.com/maps/demo-key) usando uma conta Google pessoal, como Gmail. Contas Google Workspace corporativas não são elegíveis conforme a documentação atual.
2. Clique em **Get a Demo Key**. O fluxo exige aceitar os termos do projeto de demonstração; essa aceitação deve ser feita por você na sua conta.
3. Copie a chave gerada e forneça-a para configurar no projeto, ou preencha o arquivo `.env` da raiz:

   ```dotenv
   GOOGLE_MAPS_KEY_MODE=demo
   GOOGLE_MAPS_BROWSER_KEY=SUA_MAPS_DEMO_KEY
   GOOGLE_MAPS_MAP_ID=DEMO_MAP_ID
   ```

4. Reinicie o servidor e atualize a página. A busca e o mapa precisam ser testados com a chave real antes de considerar a ativação concluída.

Não é necessário vincular faturamento nesse fluxo. A Demo Key tem cotas diárias sujeitas a alteração; ao atingir o limite, o Google pausa o serviço até o dia seguinte, sem cobrança. É uma chave para testes/prototipação, não para operação comercial em produção. A seleção do modo `demo` no código não transforma uma chave padrão em gratuita: é necessário usar a chave gerada pelo fluxo oficial Demo Key e mantê-la sem upgrade de faturamento.

`DEMO_MAP_ID` é o identificador visual usado no desenvolvimento; ele não substitui a Demo Key. Ainda precisamos da chave para carregar o mapa real.

A documentação da Demo Key lista mapas, marcadores, Places UI Kit, Place Class e outros recursos limitados. Adaptamos a seleção de endereço ao componente básico desse kit e solicitamos somente localização e endereço. A disponibilidade efetiva e as cotas serão verificadas na ativação. Se um recurso não estiver disponível, a interface apresenta erro; não habilita um serviço pago automaticamente.

## Alternativa futura — chave padrão (não usada agora)

1. Acesse o [Google Cloud Console](https://console.cloud.google.com/) com sua conta e crie/selecione um projeto para Mobilidade.
2. Para a chave padrão, vincule o projeto a uma conta de faturamento. Confira os preços e limites atuais antes de ativar o uso. A [documentação oficial de configuração](https://developers.google.com/maps/documentation/javascript/get-api-key) descreve faturamento, ativação e credenciais. Esta entrega não habilita serviços nem aceita compromissos financeiros na sua conta.
3. Na biblioteca de APIs, habilite **Maps JavaScript API** e **Places API (New)**. Não basta selecionar as APIs nas restrições da chave: elas também precisam estar habilitadas no projeto.
4. Em credenciais, crie uma chave com um nome como `mobilidade-web`.
5. Configure as restrições de aplicação como **Websites/HTTP referrers**, permitindo os endereços usados localmente:

   ```text
   http://127.0.0.1:3001/*
   http://127.0.0.1:5173/*
   ```

   Se usar `localhost` em vez de `127.0.0.1`, acrescente esses endereços exatos. Para produção, acrescente somente os domínios HTTPS da aplicação.
6. Restrinja as APIs dessa chave a **Maps JavaScript API** e **Places API (New)**. A chave web será visível no navegador por definição; as restrições de sites e APIs são parte da configuração necessária. Não reutilize uma chave de servidor sem essas restrições.
7. Salve e forneça a chave de **navegador** para configurá-la no arquivo local `.env`, ou preencha você mesmo:

   ```dotenv
   GOOGLE_MAPS_KEY_MODE=standard
   GOOGLE_MAPS_BROWSER_KEY=SUA_CHAVE_WEB
   GOOGLE_MAPS_MAP_ID=DEMO_MAP_ID
   ```

8. Reinicie `npm.cmd start` ou `npm.cmd run dev` e atualize a página. A configuração chega à web por `/api/config`; não é necessário recompilar para trocar a chave.

Para desenvolver, `DEMO_MAP_ID` é aceito pelos marcadores avançados. Para produção, crie um Map ID próprio do tipo JavaScript e preencha `GOOGLE_MAPS_MAP_ID`. Um Map ID não é uma chave de API.

Esta parte usa apenas uma chave web. Não precisa enviar senha, chave de servidor, chave de conta de serviço ou credencial administrativa do Google Cloud. A extensão mobile está descrita na [Etapa 3](etapa-3-mobile-android.md), com mapa JavaScript isolado e configuração pública própria.

## Verificação após ativar

1. Acesse o painel administrativo. Com a chave válida, o mapa ilustrativo deve ser substituído pelo Google Maps, preservando logotipo/atribuição do provedor.
2. Entre como passageiro em uma conta separada. A conta promovida a administrador deve continuar sendo usada para a gestão.
3. Digite e **selecione uma sugestão** na origem e no destino. Só digitar texto não confirma coordenadas. Confira os marcadores A/B e a identificação da estimativa como aproximada.
4. Altere um dos endereços sem selecionar uma sugestão: o botão de solicitar deve ficar desabilitado. Selecione um novo resultado e confira a nova estimativa.
5. Teste o botão de usar GPS, incluindo permissão negada. Não deve ser selecionada uma localização fictícia se o GPS falhar.
6. Entre como motorista aprovado em outra conta, fique disponível permitindo o GPS e confira a posição no painel. Teste o ciclo de corrida com origem próxima do motorista.

## Validação local

- 28 testes aprovados: os existentes e testes de coordenadas, seleção assíncrona, GPS, configuração pública, seleção pelo UI Kit básico e separação entre modo Demo Key e padrão.
- Compilação web aprovada, com carregamento separado dos módulos do Maps e do autocomplete.
- Nenhuma migração adicional de banco é necessária: a corrida já guarda a origem/destino com coordenadas e descrição.
- A configuração da chave e a conectividade do SDK/Places já foram verificadas; a renderização, o autocomplete, detalhes do endereço e permissões de GPS ainda precisam de teste no navegador. O diagnóstico de conectividade pode ser repetido por `node --env-file=.env scripts/check-google-maps.mjs`; ele não exibe a chave nem faz consultas de detalhes, e não valida faturamento/tipo da chave na conta Google.
- A auditoria npm reportou quatro avisos altos na cadeia de ferramentas de desenvolvimento (`picomatch`, `fdir`, `tinyglobby`, `vite`). Não foi aplicado o downgrade incompatível sugerido automaticamente. Revisar a atualização dessa cadeia antes da distribuição; isso não é uma vulnerabilidade introduzida pelo cliente Google Maps.

Referências: [carregamento do SDK](https://developers.google.com/maps/documentation/javascript/load-maps-js-api), [autocomplete atual](https://developers.google.com/maps/documentation/javascript/place-autocomplete-new), [marcadores avançados](https://developers.google.com/maps/documentation/javascript/advanced-markers/add-marker) e [configuração e restrições da chave](https://developers.google.com/maps/documentation/javascript/get-api-key).
