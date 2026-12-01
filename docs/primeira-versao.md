# Primeira versão — decisões e limites

O objetivo desta entrega é validar uma corrida de ponta a ponta entre passageiro e motorista, com acompanhamento administrativo e contabilização demonstrativa.

## Decisões

1. **Execução local sem credenciais externas.** O backend Node com persistência em JSON permite testar o produto agora. Não há projeto Supabase/Firebase provisionado. O domínio de corridas e finanças está separado do servidor para facilitar sua migração para transações PostgreSQL e funções autenticadas.
2. **Web com os três perfis.** Além da administração, o navegador oferece interfaces de teste de passageiro e motorista para validar o fluxo sem aparelho.
3. **Mobile separado.** Expo SDK 58, TypeScript e Expo Router. O Router organiza as telas sobre React Navigation; a API e regras são as mesmas da web. Configuração e instalação independentes evitam misturar as versões React do Expo e da web.
4. **Atualização por polling.** A consulta de estado ocorre a cada dois segundos. Supabase Realtime e notificações push ficam para a integração de infraestrutura.
5. **Geolocalização limitada.** No mobile, GPS em primeiro plano ativado explicitamente pelo motorista. Na web, envio manual de uma leitura. Nenhum deles oferece rastreamento contínuo em segundo plano. O mapa web é ilustrativo, a linha desenhada não é rota calculada; no mobile, o mapa usa o serviço nativo.
6. **Finanças simuladas.** Comissão provisória de 20%, retenção limitada à diária no dia UTC e saldo sem possibilidade de saque. Não há Payment Intents, repasse, cobrança recorrente, conta Connect ou confirmação de pagamento externo. O estado financeiro tem marcação de simulação.

## Segurança e operação local

- Cadastro só permite passageiro ou motorista. Administrador apenas por seed local.
- Motorista pendente não pode entrar online, transmitir GPS nem aceitar corridas.
- Alterações de perfil não permitem mudar permissões ou aprovação.
- Passageiros acessam suas viagens. Motoristas acessam suas viagens e chamadas elegíveis, sem contato do passageiro antes do aceite.
- O aceite e a contabilização não têm operações assíncronas dentro da mutação; no processo único Node isso evita dois aceites e lançamentos duplicados. A migração para banco deve preservar a exclusividade por transações/constraints.
- Senhas scrypt com salt, tokens em memória, expiração e logout. Limite simples de tentativas no login. O ambiente usa contas e senha públicas de teste.
- JSON local não substitui um banco transacional, trilha de auditoria de produção, cópias de segurança ou operação distribuída. Não hospedar esta configuração com dados reais.
- O npm reportou três avisos moderados encadeados em `minimatch → @expo/fingerprint → expo`, em ferramentas do SDK 58. Não foi aplicado o downgrade incompatível sugerido automaticamente. Revisar atualização do Expo antes de distribuição.

## Ainda fora desta entrega

Integrações Supabase/Stripe/Google Routes, SMS, documentos, busca livre de endereços, tratamento de falhas de cartão, cancelamento em trajeto, inadimplência, saque, background location, notificações push, produção, termos e lojas. O prazo de aprovação das lojas depende de terceiros e não é validado por um bundle local.

## Critério de validação local

Solicitar corrida como passageiro, aceitar como motorista aprovado, percorrer os estados na ordem, finalizar uma única vez e conferir a composição do valor no financeiro, mantendo o mesmo estado entre sessões. Reiniciar o backend preserva as viagens e pede novo login.
