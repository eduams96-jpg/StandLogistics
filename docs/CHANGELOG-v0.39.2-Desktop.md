# v0.39.2 Desktop — Centro de Dados e limpeza estrutural

## Dados unificados
- Nova entrada única **Dados** no menu lateral.
- **Saúde dos Dados**, **Importar**, **Ficheiros** e **Migração** passam a viver como separadores internos da mesma área.
- As rotas antigas continuam compatíveis e abrem automaticamente o separador equivalente.
- Novo separador **Caixa de Entrada**, pensado para mostrar primeiro o que merece atenção.

## Caixa de Entrada de Dados
- Score global de qualidade e contagem dos pontos críticos/altos.
- Lista de problemas prioritários com acesso direto ao registo relevante.
- Atalhos para Importar, Ficheiros, Qualidade e Migração.
- Resumo de anexos, espaço ocupado, perfis de importação e histórico de migrações.
- Migração é apresentada como ferramenta avançada, sem competir com as tarefas frequentes.

## Interface e arquitetura
- A nova área de Dados tem folha de estilos própria em `public/styles/data-area.css`.
- Metadados, rotas e shell da área foram extraídos para `public/modules/data-area.js`.
- O `app.js` mantém compatibilidade com os renderizadores existentes, evitando uma refatorização destrutiva.
- Corrigidos refreshes internos de Qualidade/Ficheiros para manterem o utilizador dentro da nova área unificada.
- Corrigida colisão de estilos entre a navegação principal e os separadores internos.

## Compatibilidade
- Schema permanece na versão 3.
- Dados, anexos, backups e configuração continuam separados do programa.
- Atualização direta suportada a partir da v0.39.1.
