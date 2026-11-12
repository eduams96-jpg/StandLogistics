# Arquitetura Lite — v0.30.5

```text
Browser no PC / telemóvel
          |
          v
Servidor local Node.js
          |
     +----+----+
     |         |
  SQLite    data/files
     |         |
     +----+----+
          |
       backups
```

Não há Docker, PostgreSQL ou MinIO obrigatórios.

## Fonte de verdade

A base SQLite é a fonte de verdade para os dados ligados à nova aplicação.

A interface comunica com uma API local (`/api`) em vez de escrever diretamente no `localStorage`.

## Ficheiros

Os bytes ficam em `data/files`.

A base de dados guarda:
- entidade;
- ID;
- categoria;
- nome;
- MIME;
- tamanho;
- SHA-256;
- caminho relativo.

## Módulos já centralizados

- Login;
- Dashboard;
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

## Escalabilidade

Para um utilizador principal e acessos ocasionais no telemóvel/PC secundário, SQLite é uma solução adequada.

Se no futuro passarmos para vários utilizadores simultâneos, esta API permite trocar SQLite por PostgreSQL sem reconstruir toda a interface.
