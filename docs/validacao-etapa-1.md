# Validação — banco e autenticação

## Verificações locais

- 19 testes automatizados aprovados: protótipo, RPCs, configuração, armazenamento seguro, migração PostgreSQL e detecção de mudança de ambiente em abas abertas.
- Migração executada em PGlite com papéis `anon`/`authenticated` e schema `auth` mínimo, incluindo RLS e negação de escritas diretas.
- Testados: metadados sem promoção de privilégios, motorista pendente, leitura entre contas, transições, aceite repetido, registro único, cancelamento sem lançamento, retenção máxima de diária e bloqueio do GPS de terceiros após concluir a corrida.
- Chaves secretas rejeitadas na configuração; API demonstrativa desativada quando o modo é Supabase.
- Compilação web aprovada.
- TypeScript e lint mobile aprovados.
- Exportação Android aprovada. Uma exportação com configurações públicas fictícias do modo Supabase também é usada para verificar esse caminho de compilação; ela não se conecta a um projeto real.

## Não homologado ainda

O usuário criou o projeto `lbnhdywuzmydecaotcxh` e executou a migração com sucesso no SQL Editor. O agente validou a chave pública, a disponibilidade de `get_state` e das cinco tabelas, todas recusando acesso anônimo com `42501`. E-mail habilitado e telefone desabilitado. O modo Supabase foi ativado na configuração web/API e mobile; servidor reiniciado em `http://127.0.0.1:3001` com página HTTP 200 e login demonstrativo desativado (410). A integração administrativa ainda não está conectada. Não foram cadastrados administradores reais nem configurados provedores SMTP/SMS pelo agente.

O teste PostgreSQL não substitui os testes do serviço Supabase Auth, PostgREST, infraestrutura, entrega de mensagens ou aparelho. Os fluxos de cadastro, confirmação de e-mail, recuperação, login SMS, renovação e logout precisam ser validados no projeto real. A revisão visual e os links em aparelho também permanecem pendentes.

O modo `demo` continua disponível como opção explícita, mas os arquivos `.env` desta instalação agora usam `supabase`. A verificação anônima comprova disponibilidade e recusa de acesso público; não substitui homologação autenticada de RLS, cadastro, confirmação de e-mail, recuperação e administração no projeto hospedado.

## Cadastro em uma aba aberta antes da ativação

O usuário encontrou a mensagem de API demonstrativa desativada ao cadastrar. O servidor foi verificado e já estava em Supabase. A mensagem indica uma chamada pelo fluxo antigo; uma aba carregada antes da troca de ambiente é uma causa compatível. Foi adicionada checagem de configuração antes de enviar login/cadastro, detecção ao recuperar foco e atualização automática quando o ambiente/projeto muda. A página HTML passou a usar `Cache-Control: no-store`. A nova compilação foi publicada no servidor local e verificada por HTTP. Para substituir JavaScript já carregado em uma aba antiga, usar Ctrl + F5 uma vez. O cadastro com uma conta real ainda precisa ser confirmado pelo usuário.
