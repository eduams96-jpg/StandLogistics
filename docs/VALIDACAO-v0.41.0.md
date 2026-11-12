# Stand Logistics v0.41.0 — relatório de validação

Data: 6 de outubro de 2026. Plataforma de execução: Windows x64. Schema SQLite: **3**, sem migração de versão. Arquitetura modular preservada.

## Base e proveniência

Base exclusiva de código: `StandLogistics_v0.40.2_Desktop_Source.zip`, SHA-256 `bdfe4372806414c060fa2b991b2327c0c358317b05a298904236615aa6952f45`. O ZIP original foi recuperado do ficheiro local de pré-visualização. As alterações da sessão anterior foram reconstruídas a partir dos registos locais de edição e auditadas e testadas novamente nesta ronda. A validação atual não depende de testes antigos guardados no ZIP.

O ZIP v0.40.0 fornecido pelo utilizador foi usado exclusivamente como fixture de compatibilidade: o seu programa foi aberto, foi criado um registo pela interface e o Setup final atualizou essa instalação preservando esse registo. Não forneceu código à nova versão. A instalação de produção do utilizador não foi alterada pelos testes.

## Ronda operacional

| Área | Revisão e resultado concreto |
|---|---|
| Auditoria inicial / updater | Fluxo interface→API→helper→ficheiros→arranque/rollback; diário durável, recuperação de fases interrompidas, identidade de processos, caminhos e logs; programa permanece utilizável se o helper não arrancar. |
| 1. Feiras / dossier / preparação | Regra partilhada por UI e backend; Feira vazia a 0%; critérios não aplicáveis excluídos; dados associados impedem exclusão indevida; bloqueios críticos separados da percentagem; explicação no dossier. Ações e listeners sem duplicar pedidos. |
| 2. Timeline | Datas e horas preservadas; fases sem data não geram eventos; dossier PDF confirma a hora. |
| 3. Gestão de equipa | Cobertura e conflitos, sobreposições completas, indisponibilidade legada e exclusão de trabalhadores arquivados. |
| 4. Documentos / ficheiros | Documentos e anexos associados à Feira incluídos nos fluxos operacionais; upload, descarga, backup/restore e preservação de anexo após update/rollback testados. |
| 5. Custos / orçamento | Categorias orçamentadas disponíveis ao criar custos; orçamento arquivado excluído das sugestões; totais de Financeiro, Compras e fornecedores coerentes sem somar registos arquivados. |
| 6. Hoje | Fases do próprio dia com hora; prioridades operacionais sem Feiras arquivadas/concluídas/canceladas. |
| 7. Planeamento | Agenda, cobertura, conflitos e navegação para dossier revistos; persistência após guardar e recarregar testada. |
| 8. Perfis | Próxima Feira ignora operações inativas; perfis e estatísticas de fornecedores usam os mesmos registos ativos. |
| 9. Pesquisa / Command Palette | Pesquisa tolerante a acentos e resultados antigos descartados; abertura do dossier com conjunto pesado testada. |
| 10. Automações | Prazos SMTP, erros de socket/TLS/STARTTLS, prevenção de envios sobrepostos, deduplicação diária e recuperação após interrupção; estado de envio incerto não é reenviado automaticamente; repetição manual com confirmação e cancelamento testados. |
| 11. UX | Revisão das 19 áreas; foco de formulários preservado, erros visíveis, campos mantidos após falha e possibilidade de repetir; duplo clique produz um só pedido. |
| 12. Bugs finais | Corrigidas inconsistências de arquivo, corrida no dossier, referências recuperadas, falhas silenciosas e limpeza parcial de instalações anteriores quando há ficheiros bloqueados. |
| 13. Performance | Simulação de três anos, navegação pesada, gravação/reload, soaks de backend e navegador; sem trabalho destinado apenas a reduzir KB. |

Estas áreas incluem funcionalidades já existentes que foram revistas e exercitadas; a ronda não substitui a aplicação por uma nova implementação.

## Aceitação e evidência

| Verificação | Resultado |
|---|---|
| Suite completa após promoção | **85 passaram, 0 falharam**; `suite.json`, incluindo simulação, backups, migração legada, SMTP, autorização, operações e updater. |
| Sintaxe e imports relativos / lazy | **171 ficheiros JS/MJS/CJS, 132 referências relativas, 0 problemas**; módulos lazy também exercitados na suite e nas 19 áreas E2E. |
| Código nativo | **10 testes passaram**, em updater e Setup; `go vet` passou. Inclui truncamento de diário, recuperação, marcadores, ciclo de instalação e ficheiro bloqueado durante limpeza. |
| E2E principais | Feira, fases com horas, trabalhador, equipa, tarefa, upload, dossier, orçamento, custo, critérios de preparação, cancelamento/CRUD, falha/repetição, Planeamento, pesquisa, reload/persistência, automações, SMTP, staging e falha do helper. Sem erros de página. |
| E2E de coerência / gravação | Feiras inativas excluídas sem apagar registos; Financeiro/Compras/fornecedor coerentes; falha 503 seguida de repetição e duplo clique em trabalhador, fornecedor e custo: um pedido por tentativa, campos preservados, um registo final. |
| Simulação pesada | 150 trabalhadores, 108 Feiras, 324 projetos, 1 512 atribuições, 648 viagens, 3 024 tarefas, 1 512 requisitos, 648 orçamentos, 2 160 custos, 450 documentos e 30 anexos; backup/restore, hashes e reabertura passaram. |
| E2E pesado | 58 navegações; dossier, guardar/recarregar e Command Palette com dados de três anos. Máximo observado e memória constam de `heavy-ui.json`; limite de 20 s por navegação e crescimento de heap abaixo de 64 MiB cumpridos. |
| Soak final de navegador | **30.01 minutos**, 264 ciclos, 5016 navegações e 264 gravações. Recarregamento a cada 40 ciclos. Crescimento de heap retido: 1,716,060 bytes; pico: 4,408,080 bytes. Sem erros de página. |
| Soaks adicionais | Sessão anterior de 10 minutos e soaks de backend de 280 e 900 pedidos na suite. O ensaio exploratório de duração maior foi substituído após correções e não é apresentado como gate aprovado. |
| Desktop real | Electron, backend local, sem login Desktop, popup de dossier e PDF real de 95 175 bytes. Duas instâncias com portas distintas, identidade de backend correta e dados isolados. |
| Update original 0.40.2→0.41.0 | Usou o helper original inalterado, SHA-256 `85c1a018d72c9bcf81f2d43b1e1712df0b713d905d374b6f0f4094536543c6d5`, através da transição. Os **95 ficheiros e o conjunto completo instalado** coincidem byte-a-byte com o pacote entregue. Dados e anexo preservados. |
| Novo updater, fluxo normal UI | Candidate com código final e identificação 0.40.2 atualizado para 0.41.0 pelo botão; novo helper SHA-256 `a63dd5879a8d2aa62db42f32b445cfc8000efc6518756f19fd252113dddf0c33`. Update e rollback com arranque saudável, ficheiros completos iguais e dados/anexo preservados. Esta fixture não é confundida com a base 0.40.2 original. |
| Rollback | Original 0.40.2 restaurada, conjunto completo igual e novos ficheiros removidos; dados e anexo preservados. Falha deliberada no arranque de atualização restaura bytes anteriores e reinicia programa saudável. |
| Interrupção real | Helper real terminado na fase `prepared`; aplicação fechada e reaberta; diário recuperado, bytes anteriores iguais, dados mantidos e bloqueio de atualização removido. |
| Setup limpo / por cima | Executável final testado de raiz e sobre **0.40.2 e 0.40.0 originais**, abertas com registos criados pela UI. Ficheiros esperados iguais, arranque automático, atalhos e registo Windows corretos. |
| Setup com falha / recuperação | Novo programa deliberadamente incapaz de arrancar: restaura árvore anterior byte-a-byte e reinicia-a; registos preservados. Bootstrap recupera com `resources/app` ausente. |
| Preservação byte-a-byte | Instalação com aplicação parada preserva todos os ficheiros pessoais da pasta `data`; depois de abrir, registos e anexos mantêm-se. Desinstalação preserva os ficheiros pessoais byte-a-byte. |

Os testes de instalação exportam e repõem a chave de desinstalação Windows existente, usam perfis e pastas isoladas e encerram apenas executáveis da instalação de teste. O `.slupdate`, o payload incorporado no Setup e os ficheiros da árvore fonte promovida são comparados por SHA-256. O ZIP fonte completo é relido e comparado ao respetivo manifesto.

## Como atualizar a tua versão

**Para a v0.40.0: usa o Setup Windows v0.41.0.** Mantém o mesmo utilizador e as mesmas pastas da instalação existente. O `.slupdate` requer versão mínima 0.40.2.

Para a v0.40.2 original, usa o Setup ou o ZIP de transição incluído. O ensaio do botão original confirma que copia ficheiros mas não confirma o novo arranque; a transição usa a API/helper originais com o contexto de arranque corrigido. Após instalar a v0.41.0, o fluxo normal de Definições usa o novo updater validado.

## Limites da validação

- Execução real em Windows x64 nesta máquina; o helper Linux foi compilado, mas não foi executado. Não se declara cobertura de outros sistemas ou de todas as configurações Windows.
- O Setup descarrega Electron 37.2.6 Windows x64; nos E2E foi servido localmente o ZIP oficial completo (123 959 918 bytes), com SHA-256 oficial `f7732d90dc70b9c7415a06f97f47f1ad45af8d6d89f557f6b00cee613f9a508e`. Isto valida download/verificação/extração e instalação; não é um teste de todas as condições de rede externa. O Setup não tem assinatura Authenticode.
- SMTP foi testado com servidores locais controlados, incluindo TLS/STARTTLS e falhas; não foram enviados emails externos nem testadas credenciais de um fornecedor real.
- Abertura do programa modifica legitimamente WAL, controlo e auditoria. A preservação byte-a-byte de todos os ficheiros pessoais foi exigida com a aplicação parada; após abrir, verifica-se a conservação de registos/anexos. Logs e metadados de atualização mudam por definição.
- Soak de 30 minutos e limites de memória/tempo são evidência dos cenários executados, sem provar ausência absoluta de fugas ou desempenho idêntico em todas as máquinas.
- Relatórios históricos permanecem no ZIP fonte como histórico. A evidência desta entrega é exclusivamente `docs/validation-v0.41.0`; ensaios exploratórios falhados ou substituídos não são apresentados como aprovações finais.

## Entrega e reprodução

Entregáveis: `.slupdate`, ZIP completo de código-fonte, Setup Windows, este relatório e ZIP auxiliar de transição 0.40.2. `SHA256SUMS.txt` permite verificar os ficheiros entregues. O código-fonte inclui backend, módulos UI, updater e Setup Go, scripts PowerShell, testes, ferramentas de compilação e evidência final; exclui dados pessoais e pastas temporárias dos testes. Não inclui o runtime Electron completo: o Setup obtém-o e verifica-o.

Consulta `ATUALIZACOES-E-INSTALACAO.md` para instalação e `validation-v0.41.0` para resultados reproduzíveis. O manifesto `source-files.json` descreve os bytes incluídos no ZIP fonte; `artifact-integrity.json` regista a comparação dos pacotes finais.
