# Validação da primeira versão

Data: 17/11/2026.

| Verificação                                | Resultado            |
| ------------------------------------------ | -------------------- |
| Compilação web com Vite                    | Aprovada             |
| Testes de integração da API                | 7 aprovados          |
| Checagem TypeScript mobile                 | Aprovada             |
| Lint mobile                                | Aprovado, sem avisos |
| Exportação do bundle Android pelo Expo     | Aprovada             |
| HTTP da página, bundle web e health da API | 200                  |

Os testes cobrem entrega dos arquivos da interface, ciclo da corrida, aceite concorrente, contabilização única, autorização por perfil, isolamento de dados, cancelamento, retenção limitada à diária, validação de frota, exclusividade da locação e persistência.

Não foi possível completar a inspeção visual: o host de acesso ao navegador estava indisponível e a tentativa de acesso nativo encontrou uma janela minimizada sem captura utilizável. Os fluxos web ainda precisam de validação visual e interação manual.

Não foram executados testes em aparelho, emulador, campo, APK/AAB assinado ou iOS. A exportação Android é a validação do bundle, não de funcionamento dos serviços nativos em dispositivo. Não há homologação de mapas, GPS, WhatsApp ou serviços externos em produção.

O servidor local foi deixado disponível em http://127.0.0.1:3001 para inspeção. As contas e o roteiro de teste estão no README.
