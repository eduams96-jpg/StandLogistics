# Decisão de arquitetura — v0.30 Lite

O ramo Docker/PostgreSQL/MinIO da v0.30.3 ficou guardado como opção futura.

Para o cenário atual foi escolhida uma arquitetura mais simples:

- um PC principal;
- SQLite;
- ficheiros locais;
- servidor local leve;
- browser no PC;
- acesso ocasional pelo telemóvel/PC secundário;
- backups automáticos;
- Tailscale opcional.

## Motivo

Evita infraestrutura pesada sem regressar ao `localStorage`.

Os dados continuam centralizados numa base real e a aplicação mantém uma API, o que preserva um caminho limpo para PostgreSQL no futuro.

## Estado na v0.30.5

A camada SQLite/API já serve:
- Login;
- Dashboard/Hoje;
- Feiras;
- Projetos;
- Trabalhadores;
- Documentação;
- Viagens;
- Fornecedores;
- Financeiro;
- Compras & Faturas;
- Migração;
- Ficheiros;
- Backups.
