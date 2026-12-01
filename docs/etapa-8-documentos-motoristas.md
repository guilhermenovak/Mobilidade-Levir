# Etapa 8 — Documentos dos motoristas

## Fluxo entregue

No **Mobilidade Motorista → Meu perfil → Seus documentos**, o motorista seleciona CNH e CRLV em PDF, JPG ou PNG, até 5 MB por arquivo. Nesta primeira versão, a CNH completa deve reunir frente e verso em um único arquivo, incluindo a opção de PDF digital. A seleção usa o gerenciador de arquivos do aparelho; captura direta pela câmera e OCR não estão incluídos.

O painel web também permite envio em **Minha conta**, quando acessado pelo perfil motorista. O Passageiro não recebe essa seção. O recurso usa o Supabase configurado; a demonstração JSON não recebe documentos.

No administrativo: **Motoristas → Documentos**, ao lado do motorista escolhido. O administrador visualiza o arquivo, aprova ou recusa cada documento e informa motivo de 3 a 500 caracteres na recusa. A análise é humana: deve conferir identificação, legibilidade e validade. Não há consulta automática a órgãos públicos, validação antifraude ou controle automático de vencimento.

CNH e CRLV atuais precisam estar aprovados para liberar o motorista pelo botão **Liberar motorista com documentos aprovados** ou pelo botão de aprovação da lista. Essa exigência é validada no servidor, mesmo se o cliente chamar diretamente o RPC antigo. Aprovar um arquivo não aprova o motorista automaticamente.

## Reenvio e cadastro

- Aprovações já existentes permanecem como estão na instalação da migração.
- Todo envio concluído coloca o motorista em análise (`approved=false`) e offline até nova liberação. Isso também vale para o primeiro envio de uma conta anteriormente aprovada.
- Não é possível iniciar ou concluir envio com corrida ativa. Uma seleção iniciada antes do aceite é revalidada na conclusão, para não interromper a viagem.
- Cada envio cria um arquivo e um registro novos. A versão anterior fica no histórico; parecer, motivo, administrador responsável e data não são substituídos.
- O administrador só analisa a versão atual ainda pendente. Decisões sobre uma tela desatualizada são recusadas pelo servidor.
- O motorista visualiza os motivos e pode reenviar. Envio incompleto pode ser concluído ou cancelado pela interface, sem substituir o documento atual antes da confirmação.
- Ao submeter pelo app, o GPS em segundo plano é encerrado; o servidor também muda a disponibilidade. A sincronização existente recupera a suspensão nos demais clientes. As telas documentais têm botão de atualização próprio.

## Armazenamento e autorização

Bucket privado `driver-documents`, com limite de 5 MB e tipos MIME PDF/JPEG/PNG. Arquivos ficam em caminhos gerados pelo servidor (`UUID do motorista/UUID do documento.extensão`); nomes originais não são persistidos. A aplicação verifica assinatura básica do arquivo e tamanho antes de enviar. Essa verificação não substitui a revisão do conteúdo nem um antivírus.

O upload usa ArrayBuffer, sem sobrescrita, conforme o fluxo React Native do Supabase. Um RPC reserva o caminho; a política de Storage permite inserir apenas no estágio reservado da própria conta. A confirmação confere existência, tipo MIME e tamanho registrados pelo Storage antes de promover o envio à análise. Não se grava um documento aprovado que ainda não existe no Storage.

RLS protege metadados e objetos: o motorista acessa somente seus documentos, o administrador acessa os necessários à análise, e passageiros/outros motoristas/anônimos não têm acesso. Não há escrita direta na tabela documental. Políticas restritivas isolam o bucket mesmo diante de políticas permissivas genéricas de outras integrações.

Arquivos finalizados não podem ser alterados ou apagados pela aplicação. Escritas de Storage travam o registro do estágio para serializar upload/limpeza com a confirmação, evitando apagar um arquivo ao mesmo tempo em que ele é enviado para análise. Cancelamento de estágio remove o arquivo pela API de Storage antes de encerrar o registro; o SQL não apaga objetos físicos.

Visualização usa URL assinada com validade de dois minutos, criada sob a sessão autorizada. Não é uma URL pública permanente. Quem possuir esse link poderá abri-lo durante sua validade; não compartilhar. As URLs ficam apenas no estado temporário da interface, sem persistência ou logs da aplicação. Logout não revoga um link já emitido antes de sua expiração. A cópia de upload no cache do app é removida após seleção/envio, inclusive em falhas; o arquivo original escolhido pelo usuário não é removido. O navegador/leitor externo pode conservar sua própria cópia após abrir um arquivo.

## Ativação no Supabase

Gerado na raiz:

```powershell
node scripts/prepare-documents-activation.mjs
```

Execute **uma única vez** o conteúdo de `supabase/activate-documents.local.sql` no SQL Editor do projeto Mobilidade, depois da etapa 1. Não repita os scripts de rotas/Realtime. Esta migração não depende da etapa de notificações nem de Firebase.

O arquivo cria a tabela, o bucket privado, as políticas e os RPCs; atualiza a aprovação do motorista para exigir os documentos atuais. Não remove usuários, corridas nem lançamentos financeiros e não suspende automaticamente as aprovações antigas ao instalar. Reenvios concluídos passam a exigir nova aprovação conforme descrito acima.

Verificação somente de instalação/proteção anônima:

```powershell
node --env-file=.env scripts/check-documents-activation.mjs
```

O diagnóstico não lê arquivos nem valida uma sessão autenticada. A ativação hospedada e o ciclo real de Storage precisam ser confirmados depois da execução do SQL.

## Validação

APK Android ARM64 gerado e assinado: `artifacts/android/Mobilidade-motorista-documentos-teste-arm64.apk` (também no caminho estável `Mobilidade-motorista-teste-arm64.apk`), pacote `com.mobilidade.levir.motorista.preview`, 31.426.391 bytes, SHA-256 `DBF05D2952D23501377E4D74343B3BA6FBE3B7F1B1A99DC8F49D0A8B2B321E71`. Perfil embarcado Motorista e assinatura conferidos pelo script de build; permissões de GPS em segundo plano continuam presentes no APK. O arquivo inclui a funcionalidade da etapa 7.

59 testes automatizados aprovados, compilação web e TypeScript/lint mobile sem erros. Os testes documentais cobrem assinatura/tamanho do arquivo, troca de conta durante seleção, upload sem sobrescrita, recuperação de falhas, RLS e políticas permissivas concorrentes, acesso negado a outros perfis, histórico, motivo de recusa, autoria da análise, aprovação condicionada aos dois arquivos e bloqueio durante corrida ativa.

Os testes SQL usam PGlite com esquema Storage controlado. Não executam o serviço HTTP real do Supabase Storage nem substituem a instalação em aparelho. Os módulos oficiais `expo-document-picker` e `expo-file-system` foram instalados pelo Expo para o SDK 58. iOS requer build assinada; ela não foi gerada nesta entrega.

Para homologar: envie arquivos de teste sem dados pessoais reais; abra como admin, recuse um deles, confira o motivo no motorista e reenvie. Aprove ambos e libere o motorista. Repita o reenvio já aprovado, a tentativa durante corrida, a perda de rede e o acesso com outra conta. Use dois motoristas para confirmar o isolamento no Storage hospedado.

Referências: [Expo DocumentPicker](https://docs.expo.dev/versions/v58.0.0/sdk/document-picker/), [Expo FileSystem](https://docs.expo.dev/versions/v58.0.0/sdk/filesystem/), [upload Supabase](https://supabase.com/docs/guides/storage/uploads/standard-uploads) e [controle de acesso Storage](https://supabase.com/docs/guides/storage/security/access-control).
