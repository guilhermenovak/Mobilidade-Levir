# Mobilidade

A etapa de banco e autenticação Supabase está configurada neste ambiente, com login por e-mail e perfil administrativo confirmados. Consulte [Etapa 1 — Supabase](docs/etapa-1-supabase.md). Sem configuração, os comandos abaixo continuam usando a demonstração local.

A integração web com Google Maps e busca de endereços usa a Maps Demo Key configurada localmente. A renderização web foi confirmada pelo usuário. Consulte [Etapa 2 — Mapas](docs/etapa-2-mapas.md). O mobile também inclui busca de endereços reais, mapa e GPS; veja [Etapa 3 — Android](docs/etapa-3-mobile-android.md). O percurso pelas ruas e a tarifa pela distância viária foram implementados na [Etapa 4 — Rotas](docs/etapa-4-rotas.md). O usuário aplicou a migração no Supabase, com presença e proteção do novo RPC verificadas; o usuário confirmou que as rotas e o cálculo de preço funcionam na web. A validação no mobile continua pendente.

Primeira versão funcional para validar o fluxo de corridas antes das integrações externas.

O mobile agora gera dois aplicativos: **Mobilidade Passageiro** e **Mobilidade Motorista**, com identificadores, cadastro e login próprios por perfil, mantendo o mesmo Supabase. Consulte [Etapa 6 — Apps separados](docs/etapa-6-apps-separados.md) para builds e os novos links de autenticação. O painel administrativo continua na web.

O Motorista inclui GPS em segundo plano com ativação explícita, serviço visível no Android e parada ao ficar offline/sair. Usa o Supabase e dispensa Firebase. Veja [Etapa 7 — GPS em segundo plano](docs/etapa-7-gps-segundo-plano.md); testes com tela bloqueada em aparelhos ainda precisam ser realizados.

A [Etapa 8 — Documentos](docs/etapa-8-documentos-motoristas.md) acrescenta envio privado de CNH/CRLV, análise pelo administrador, motivo de recusa e histórico. Depois de ativar a migração no Supabase, novas liberações exigem os dois documentos aprovados. O motorista acessa em Meu perfil e o administrador em Motoristas → Documentos.

Para testar pelo Expo Go (SDK 58), há comandos próprios e QR codes separados na [Etapa 9 — Expo Go](docs/etapa-9-expo-go.md). Inicie `npm.cmd run mobile:go:passageiro` e, após o QR aparecer, `npm.cmd run mobile:go:motorista` em outro terminal. Essa prévia usa a rede Wi-Fi local e exige os servidores ligados; GPS em segundo plano e push continuam exigindo build própria.

A [Etapa 10 — Home do Passageiro](docs/etapa-10-home-passageiro.md) remove o mapa da home de espera e acrescenta escolha de partida/destino na mesma tela, com painel deslizante sobre o mapa e resumo do trajeto antes da confirmação.

A [Etapa 11 — Home do Motorista](docs/etapa-11-home-motorista.md) aplica os mesmos estilos e painel compartilhado à operação: disponibilidade, resumo, atalhos e mapa de chamadas/corrida, preservando GPS, notificações e transições existentes.

Os perfis iOS de beta para TestFlight estão preparados na [Etapa 12](docs/etapa-12-testflight.md), com variáveis públicas no EAS. A geração do IPA aguarda configuração interativa das credenciais Apple; nenhum app foi enviado ao TestFlight nesta etapa.

APKs Android corrigidos em 02/12/2026 estão em `artifacts/android`, separados para celulares ARM64 e emuladores x86_64. Consulte a [Etapa 13 — APKs Android](docs/etapa-13-apks-android.md) para nomes, hashes e validações. Passageiro e Motorista x86_64 foram instalados e abertos no emulador, chegando às respectivas telas de login sem crash nessas execuções.

A [Etapa 5 — Tempo real e alertas](docs/etapa-5-tempo-real-alertas.md) acrescenta canais privados, GPS contínuo em primeiro plano, marcadores suaves e alertas dentro do app. O envio push com app fechado está implementado no servidor e no mobile, aguardando ativação SQL, vínculo do projeto Expo e credenciais Android/iPhone para homologação.

## Executar no computador

Requer Node.js 22.12 ou superior. No PowerShell, use `npm.cmd` se a política local bloquear `npm.ps1`.

```powershell
npm.cmd install
npm.cmd run dev
```

- Interface: http://127.0.0.1:5173
- API: http://127.0.0.1:3001/api/health

Para servir a versão compilada, execute `npm.cmd run build` e `npm.cmd start`. Nesse modo, interface e API ficam em http://127.0.0.1:3001.

## Contas de demonstração

Todas usam a senha `demo1234`.

| Perfil                          | E-mail                |
| ------------------------------- | --------------------- |
| Administrador                   | admin@demo.local      |
| Passageiro                      | passageiro@demo.local |
| Motorista aprovado e disponível | motorista@demo.local  |
| Motorista aguardando aprovação  | juliana@demo.local    |

Os dados são fictícios. Na demonstração JSON, a aprovação é administrativa sem upload. No Supabase, a etapa 8 acrescenta análise documental após ativação. Novos motoristas precisam ser aprovados antes de receber chamadas. Novos cadastros não podem criar administradores.

### Testar uma corrida

1. Abra o endereço em duas abas **independentes** e faça login como passageiro e motorista. As sessões web usam `sessionStorage`, permitindo perfis diferentes por aba; uma aba duplicada pode copiar a sessão inicial, então saia e escolha o perfil desejado.
2. Como passageiro, escolha origem e destino e solicite a corrida.
3. Como motorista, aceite a chamada. Caso esteja offline, use “Ficar disponível”.
4. Avance pelas ações “Cheguei ao local”, “Iniciar corrida” e “Finalizar corrida”.
5. Confira o histórico e a carteira. O administrador acompanha os mesmos dados em uma terceira aba.
6. Para testar frota: aprove Juliana, cadastre outro veículo e vincule uma locação aos dois. Carlos já começa com um veículo alugado.

Com a migração Realtime ativada, os perfis Supabase recebem eventos privados e recuperam o estado autorizado imediatamente, com reconciliação periódica e contingência se a conexão cair. A demonstração local conserva consultas a cada dois segundos. Só o primeiro motorista consegue aceitar a chamada. O servidor valida as transições e permissões, independentemente dos botões exibidos.

## Aplicativo Android/iOS

O projeto Expo fica em `apps/mobile` e compartilha os dados Supabase com a web. As dependências são instaladas separadamente para manter a versão React Native independente da web.

Para escolher a versão durante o desenvolvimento, execute na raiz `npm.cmd run mobile:passageiro` ou `npm.cmd run mobile:motorista`. Cada APK tem seu próprio identificador e pode ser instalado ao lado do outro. As configurações de lojas e os redirecionamentos de autenticação estão na etapa 6.

```powershell
cd apps/mobile
npm.cmd install
```

Na raiz, execute `npm.cmd run mobile:config` para copiar somente as configurações públicas do `.env` raiz para `apps/mobile/.env`. No modo Supabase, o app acessa o banco pela internet e não depende da API local nem do computador ligado.

Para usar a demonstração local, copie `apps/mobile/.env.example` para `apps/mobile/.env`, escolha `EXPO_PUBLIC_BACKEND=demo` e substitua o IP de exemplo pelo IP do computador. Nesse modo, disponibilize a API para a rede local em um terminal na **raiz**:

```powershell
$env:HOST = '0.0.0.0'
npm.cmd start
```

Em outro terminal:

```powershell
cd apps/mobile
npm.cmd start
```

Use uma build Android de teste ou uma development build compatível com o SDK 58. O APK standalone inclui o JavaScript e dispensa o servidor Expo. O modo de desenvolvimento com Metro exige acesso ao computador. A API demonstrativa local usa HTTP e dados fictícios.

O aplicativo inclui login/cadastro, busca e seleção de endereços reais, origem por GPS, mapa Google, solicitação e ciclo de corridas, perfil, atalho para WhatsApp e carteira demonstrativa. O motorista pode ativar o GPS em segundo plano enquanto estiver online, em build própria com Supabase. Sem essa ativação, o watcher de primeiro plano funciona com a tela de corridas aberta. Ficar offline ou sair encerra a tarefa de segundo plano.

Sem chave de mapas, o mobile usa locais predefinidos. Com a Demo Key atual, somente o mapa JavaScript é exibido em uma WebView isolada; login, busca, GPS e ações continuam em componentes React Native. A chave é exclusiva para protótipos e não habilita publicação nas lojas.

## Regras provisórias implementadas

- Categoria única e pontos de teste em São Paulo.
- Chamadas disponíveis para motoristas aprovados, online, sem outra corrida ativa e a até 15 km da origem.
- `SEARCHING → ACCEPTED → ARRIVED → IN_PROGRESS → COMPLETED`.
- Cancelamento permitido antes do início; cancelamento durante o trajeto será definido depois.
- Uma corrida ativa por passageiro e uma por motorista.
- Tarifa de R$ 5,00 + R$ 2,50/km, mínimo de R$ 12,00. Com a migração de rotas ativada no Supabase, usa distância viária do Google e cotação de cinco minutos, sem trânsito em tempo real. O modo demonstrativo mantém a aproximação em linha reta com fator 1,35 e tempo de 3 min/km.
- Comissão de 20%. Sobre o restante, retenção do aluguel até alcançar a diária cadastrada. Nunca gera saldo líquido negativo. A diária desta demonstração usa dia contábil UTC.
- Carlos tem diária demonstrativa de R$ 80,00; as primeiras corridas podem ter saldo líquido zero até completar essa retenção.
- Registro financeiro único por corrida finalizada. Nenhuma operação financeira externa é executada.
- Contrato assinado fora do aplicativo, com vínculo manual no painel.
- Telefone só compartilhado entre participantes após o aceite. Cadastre código do país no perfil para usar WhatsApp.

## Estrutura e dados

```text
apps/api/       API Node.js, autenticação e regras de negócio
apps/web/       React + Vite, painel e interfaces de teste dos perfis
apps/mobile/    Expo + TypeScript + Expo Router, mapas e GPS
tests/         Testes de integração da API
data/          Persistência local gerada ao iniciar (ignorada no Git)
docs/          Escopo e decisões da primeira versão
```

Dados persistidos em `data/local.json` com escrita em arquivo temporário e renomeação. Senhas com salt e scrypt; tokens de sessão aleatórios, em memória, válidos por 12 horas. Reiniciar a API encerra as sessões sem perder os dados. O backend local foi feito para **um processo**, sem múltiplas instâncias ou uso de produção.

## Verificação

```powershell
npm.cmd test
npm.cmd run build
cd apps/mobile
npm.cmd run typecheck
npm.cmd run lint
npx.cmd expo export --platform android --output-dir dist
```

Os testes cobrem ciclo da corrida, aceite simultâneo, transições inválidas, autorização, isolamento, cancelamento, teto diário de aluguel, exclusividade de locação e persistência. A exportação Android verifica o bundle JavaScript; não gera APK/AAB nem substitui testes em aparelho.

## Próximas integrações

Homologação das rotas/Realtime/GPS em segundo plano no mobile, ativação e teste do Storage documental hospedado e ativação do push com credenciais dos aparelhos; autenticação por telefone; pagamentos e webhooks; políticas de cancelamento e inadimplência; assinatura de produção e publicação nas lojas. Supabase Auth por e-mail, RLS e busca de endereços já estão integrados. Veja [as decisões de implementação](docs/primeira-versao.md), que registram os limites da entrega inicial, e as etapas posteriores para o estado atual.

# Mobilidade-Levir
