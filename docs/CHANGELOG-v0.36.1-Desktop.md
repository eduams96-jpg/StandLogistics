# v0.36.1 Desktop — Primeiro arranque e onboarding

## Primeiro arranque

- deixa de existir dependência de `PRIMEIRO-LOGIN.txt`;
- uma instalação nova abre um assistente onde o utilizador define empresa, nome, email e password;
- a criação inicial só pode ser concluída localmente no PC da aplicação;
- password mínima de 10 caracteres e confirmação no ecrã;
- após criar a conta, o utilizador entra automaticamente no assistente operacional.

## Recuperação da v0.36.0

A v0.36.1 deteta o caso específico de uma instalação v0.36.0 virgem em que foi criado `admin@stand.local`, mas o ficheiro de primeiro login não existe. Se não existirem sessões, registos ou auditoria, esse utilizador aleatório é removido para permitir ao utilizador criar a sua própria conta. Instalações já utilizadas não são alteradas.

## Primeiros passos

O assistente inicial foi reorganizado para: empresa, equipa, fornecedores, modelo base e primeira Feira. Inclui criação automática de um Modelo Base de Feira com tarefas, requisitos e as categorias financeiras padrão.
