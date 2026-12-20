# Roadmap

- [x] Corrigir as três regras irrestritas de perfis e permissões, preservando donos, gestores e membros
- [x] Substituir a leitura pública de product-media por acesso autenticado à empresa da pasta
- [x] Confirmar em nova varredura que os quatro achados críticos não estão mais ativos
- [x] Validar regressões de acesso anônimo, permissões e convites — 20 testes passaram; entrada conferida no navegador
- [ ] Testar consultas com sessão real de dono e membro — teste temporário recusado; não repetido

- [x] Auditar configuração, cadastro, listagem, PDV, catálogo e módulos v2
- [x] Criar regra única e configuração multiempresa
- [x] Integrar cálculo e apresentação em todos os pontos solicitados
- [x] Atualizar testes e validar compilação
- [x] Corrigir reprecificação do PDV por linha e aguardar a gravação antes do recebimento
- [x] Preservar integração Mercado Livre em falhas transitórias de renovação
- [x] Renovar token na reconciliação e repetir uma vez após HTTP 401
- [x] Remover a faixa “Combina com” do PDV
- [x] Considerar desconto por item nos totais à vista e no cartão do PDV
- [x] Preservar a tela do Mercado Livre em falhas transitórias de renovação
- [x] Repetir a gravação de preço na confirmação após falha anterior
- [x] Bloquear código de barras duplicado com mensagem e ações amigáveis
- [x] Evitar erro cru de código de barras nos fluxos de produto e importação
- [x] Normalizar ausência de código em todos os cadastros, validações e importações
- [x] Converter códigos de ausência existentes sem alterar códigos vazios
- [x] Conferir e listar produtos com código vazio
- [x] Alinhar arredondamento do cartão com valores em centavos e testar toda a faixa solicitada
- [x] Indicar produto inativo na mensagem de código duplicado
- [x] Excluir o marcador SEM GTIN da busca por código de barras
- [x] Proteger a busca SQL por empresa e remover execução pública
- [x] Auditar funções SECURITY DEFINER com identificadores de empresa ou entidades vinculadas

- [x] Criar os seis arquivos reutilizáveis de auditoria sem alterar banco ou tipos gerados
- [x] Ligar histórico ao menu, financeiro, vendas e produtos e criar a página filtrável sem alterar banco
- [x] Criar e validar os quatro arquivos de leitura e análise de extratos, sem alterar banco
- [x] Criar serviço e diálogo de lançamento da conciliação sem alterar banco ou tipos gerados
- [x] Criar o diálogo principal de conciliação fornecido e ativar a exportação de BankReconciliationDialog sem alterar banco
- [x] Adicionar Conciliar extrato às ações do Financeiro e conectar o diálogo sem alterar banco
- [x] Localizar a referência reportada a implementAttachedRequirements (ausente no código atual)
- [x] Validar fornecedor selecionado no cadastro antes de salvar, preservando NULL e IDs reais sem alterar banco
