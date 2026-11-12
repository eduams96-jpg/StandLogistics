# Stand Logistics v0.41.2 — preparação RC1

Base funcional: DEV-SL-001-R3. Esta versão integra três correções da ronda SL-001:

- Montantes de importação inválidos são rejeitados; deixam de se tornar zero silenciosamente.
- Encerramento PowerShell aceita os processos do snapshot que já terminaram.
- Rename do programa recupera bloqueios transitórios Windows 5/32 por até cinco segundos e falha claramente preservando a original se o bloqueio persistir.

Schema 3, arquitetura modular, interface aprovada e dados preservados. As causas/proprietários dos bloqueios históricos não são atribuídos retroativamente.

O Setup descarrega o runtime Electron (~118 MB) e verifica SHA-256. A correção nativa do instalador/uninstaller chega pelo Setup; o `.slupdate` não substitui o uninstaller instalado. 0.41.0/0.41.1 atualizam pelo botão de Definições; 0.40.2 original usa Setup ou transição API/helper com contexto de arranque corrigido. Consultar ATUALIZACOES-E-INSTALACAO.md.

0.40.0 retirada da matriz por indisponibilidade, sem afirmar update validado. Matriz final: instalação limpa, fonte original 0.40.2 em runtime isolado e Setups publicados 0.41.0/0.41.1. Preparação RC1 aguarda QA dos bytes finais e critérios completos; dados sintéticos, teste real do utilizador pendente. Nenhuma promoção neste documento.
