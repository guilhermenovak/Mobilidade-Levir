# Etapa 1 — banco e autenticação Supabase

Os aplicativos foram posteriormente separados em Passageiro/Motorista. Os novos redirecionamentos de confirmação e recuperação estão na [etapa 6](etapa-6-apps-separados.md); acrescente essas URLs no projeto hospedado ao usar as novas builds.

Esta etapa acrescenta um backend PostgreSQL/Supabase e autenticação real, mantendo o modo demonstrativo separado. **O projeto é `lbnhdywuzmydecaotcxh`, com URL `https://lbnhdywuzmydecaotcxh.supabase.co`.** A URL e a chave pública estão nos arquivos locais `.env` da API/web e do mobile, ignorados pelo Git. O usuário executou a migração com sucesso no SQL Editor. A verificação remota confirmou a presença de `get_state` e das cinco tabelas: todas recusaram acesso sem login com `42501`, conforme esperado. A autenticação por e-mail está habilitada e telefone está desabilitado. **O modo Supabase foi ativado nos dois arquivos `.env` e o servidor local foi reiniciado.** Ainda falta validar os redirecionamentos, cadastrar/confirmar uma conta real e configurar o primeiro administrador. Nenhum e-mail/SMS foi enviado pelo agente.

Para repetir a verificação de leitura: `node --env-file=.env scripts/check-supabase.mjs`. A chave pública não é exibida pelo verificador. O painel não está disponível ao agente por conexão administrativa; ajustes de Auth e criação do primeiro administrador precisam ser feitos pelo usuário no painel ou por uma integração administrativa conectada.

## O que foi implementado

- Migração das tabelas `users`, `vehicles`, `rentals`, `rides` e `wallet_transactions`, com referências, constraints e índices de exclusividade.
- RLS habilitada nas cinco tabelas. Leitura restrita ao dono ou administrador. Dados de contato entre participantes são expostos por um RPC com campos limitados; GPS do motorista não é exposto ao passageiro após finalizar a corrida.
- Escrita somente por funções RPC validadas. Não há permissão de escrita direta em tabelas por usuários, inclusive administradores.
- Perfis criados por trigger de `auth.users`. Metadados do cadastro permitem passageiro ou motorista pendente; nunca concedem administração. Alterar os metadados posteriormente não muda o papel no banco.
- Locks e índices para aceite exclusivo, uma corrida ativa por usuário, exclusividade das locações e lançamento financeiro único. Finalizações do mesmo motorista são serializadas para limitar a retenção diária.
- Web e mobile consomem o mesmo contrato sobre Supabase. O cliente carrega somente chave publishable/anon; não existe chave administrativa no aplicativo.
- Cadastro por e-mail/senha, confirmação de e-mail, recuperação de senha, logout, renovação automática da sessão e restauração da sessão. Na web, a sessão é por aba; no mobile, fica no SecureStore com armazenamento em partes e renovação quando o app está ativo.
- Cadastro/login por SMS e vinculação inicial de telefone a uma conta por e-mail. A interface SMS fica oculta até ativar a configuração e o provedor no projeto. Telefone de acesso verificado é separado do contato WhatsApp.

Os valores das corridas continuam aproximados e os lançamentos financeiros continuam **simulados**. Esta etapa não ativa Stripe, busca de endereços, rastreamento em segundo plano ou documentos.

## Criar e conectar o projeto

1. Instale e conecte a integração **Supabase** nesta conversa para permitir configurar o projeto pela conta autorizada. A conexão ainda não foi confirmada.
2. Projeto já criado pelo usuário: `lbnhdywuzmydecaotcxh`. A senha do banco deve ficar no gerenciador de segredos, nunca no código ou na conversa.
3. Quando o projeto estiver pronto, obtenha a **Project URL** e a **publishable key** nas configurações de API. A chave `anon` legada também é aceita. Nunca use `service_role` ou `sb_secret_` em variáveis públicas.
4. Aplique `supabase/migrations/202611170001_core.sql` no SQL Editor do projeto novo. A migração usa transação: se falhar, nenhuma parte deve ficar aplicada. Ela não é um script de reset nem deve ser reaplicada por cima de uma instalação existente. Com Supabase CLI conectado ao projeto certo, também pode ser aplicada por `supabase db push`.

Quando a integração estiver disponível, podemos executar a configuração hospedada e conferir os resultados nela. Não há necessidade de copiar senhas ou chaves secretas para a conversa.

## Configuração da web

Copie `.env.example` para `.env` na raiz e preencha:

```dotenv
APP_BACKEND=supabase
SUPABASE_URL=https://SEU_PROJETO.supabase.co
SUPABASE_PUBLISHABLE_KEY=SUA_CHAVE_PUBLICAVEL
SUPABASE_PHONE_AUTH_ENABLED=false
HOST=127.0.0.1
PORT=3001
```

Execute `npm.cmd run dev` ou `npm.cmd run build` seguido de `npm.cmd start`. O Node lê `.env` automaticamente pelos scripts. A web obtém a configuração pública em `/api/config`, sem recompilar para mudar o projeto. Em modo Supabase, a API do protótipo responde `410` para operações de dados ou login e não cria o arquivo/seed local. A aplicação acessa os RPCs Supabase com o JWT do usuário; não passa por uma conexão administrativa que contorne RLS.

Se houver outro servidor antigo na porta 3001, pare-o antes de reiniciar. Confirme que `/api/health` informa `mode: "supabase"`. Em produção, use HTTPS e `NODE_ENV=production`; o servidor recusa a configuração demonstrativa nesse ambiente.

## E-mails e redirecionamentos

Em Authentication > URL Configuration, configure a URL base da web e permita os destinos usados:

```text
http://127.0.0.1:5173/auth/callback
http://127.0.0.1:5173/auth/reset
http://127.0.0.1:3001/auth/callback
http://127.0.0.1:3001/auth/reset
mobilidade://auth/callback
mobilidade://auth/reset
```

Acrescente as URLs HTTPS reais quando houver hospedagem. Não use curingas amplos na configuração de produção. Mantenha confirmação de e-mail habilitada. Os templates padrão com `{{ .ConfirmationURL }}` funcionam com o fluxo de redirecionamento implementado.

Configure SMTP próprio para envios de produção, remetente e domínio verificado. O envio e a entrega precisam ser testados no projeto real; o teste local do banco não testa o provedor de e-mail. O reset leva à tela de nova senha, exige uma sessão válida e encerra o acesso após a troca para pedir novo login.

## Primeiro administrador

Cadastre uma conta sua como passageiro, confirme o e-mail e identifique seu UUID em Authentication > Users. Preencha `supabase/bootstrap-admin.sql.example` com o UUID e o e-mail dessa mesma conta e execute-o no SQL Editor. Ele só promove uma conta com e-mail confirmado. Confira a única linha retornada antes de usar o painel.

As contas `@demo.local` não são importadas; seus IDs e senhas são exclusivos do protótipo. Nenhum administrador é criado por senha padrão em Supabase.

## Aplicativo mobile

Em `apps/mobile/.env`, configure:

```dotenv
EXPO_PUBLIC_BACKEND=supabase
EXPO_PUBLIC_SUPABASE_URL=https://SEU_PROJETO.supabase.co
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=SUA_CHAVE_PUBLICAVEL
EXPO_PUBLIC_PHONE_AUTH_ENABLED=false
```

Reinicie o Expo após mudar `.env`. O aplicativo acessa Supabase diretamente, sem depender do IP do computador para os dados. O `EXPO_PUBLIC_API_URL` continua necessário apenas para o modo demonstrativo.

Links `mobilidade://` precisam de uma development build ou build instalada com o scheme configurado. Expo Go usa sua URL `exp://.../--/auth/...`; para testar links nele, inclua as URLs exatas de teste na allowlist do Supabase. A recuperação/confirmacão em aparelho ainda precisa ser homologada. Não foram geradas builds assinadas nesta etapa.

O código compartilhado sem React fica em `packages/client`. O Metro observa esse diretório; web e mobile mantêm suas instalações independentes.

## Ativar SMS/OTP

Configure o provedor SMS em Authentication > Providers > Phone, com credenciais guardadas no Supabase. Habilite o cadastro por telefone se desejar esse fluxo. Depois habilite as duas flags `SUPABASE_PHONE_AUTH_ENABLED` e `EXPO_PUBLIC_PHONE_AUTH_ENABLED` nas respectivas configurações e reinicie os aplicativos. As flags só exibem a funcionalidade; não configuram o provedor.

O login por SMS não cria contas implicitamente. O usuário escolhe explicitamente cadastrar por telefone ou pode vincular um telefone à conta existente no perfil. O cadastro direto por telefone também cria motorista pendente ou passageiro. Alterações de um telefone já verificado ficam fora da interface desta etapa, para não ignorar a confirmação adicional exigida quando a troca segura estiver habilitada.

Entrega de SMS, custos, limites, antiabuso e validação de números reais dependem da conta/provedor e precisam ser conferidos no projeto. Nenhum SMS foi disparado durante os testes locais.

## Validação e encerramento da etapa

`npm.cmd test` executa os testes do protótipo, do adaptador e da migração sobre **PGlite**, que executa PostgreSQL real em WebAssembly. O teste cria um schema `auth` mínimo e os papéis `anon`/`authenticated` para validar permissões. Ele não emula o serviço Supabase Auth nem envia e-mails/SMS.

Também devem passar a compilação web, TypeScript, lint e exportação Android. No projeto hospedado, ainda é obrigatório validar: confirmação de cadastro, login incorreto/correto, restauração de sessão, recuperação por e-mail, expiração e renovação, logout e isolamento entre duas contas reais. Validar SMS após configurar o provedor.

Só consideraremos a etapa ativada depois que o projeto existir, a migração estiver aplicada e esses fluxos reais forem verificados.

Referências usadas: [Supabase Auth](https://supabase.com/docs/guides/auth), [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security), [login por telefone](https://supabase.com/docs/guides/auth/phone-login), [recuperação de senha](https://supabase.com/docs/reference/javascript/auth-resetpasswordforemail), [Supabase com React Native](https://supabase.com/docs/guides/auth/quickstarts/react-native) e [Expo SecureStore](https://docs.expo.dev/versions/v58.0.0/sdk/securestore/).
