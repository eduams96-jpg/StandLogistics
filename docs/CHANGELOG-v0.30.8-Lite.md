# Changelog — v0.30.8 Lite

## Acabamento operacional

A Feira deixou de ter apenas criação rápida. Os blocos operacionais passam a permitir editar e eliminar diretamente:
- Projetos / Stands;
- tarefas;
- requisitos;
- contactos;
- ocorrências;
- camiões;
- alojamentos;
- viagens.

Os trabalhadores na Feira abrem diretamente a respetiva ficha.

## Ligações entre entidades

- Projeto → Feira;
- Feira → Trabalhador;
- Custo → Stand;
- Custo → Fornecedor;
- Custo → Fatura.

O cartão financeiro da Feira ganhou uma vista de detalhe própria.

## Pesquisa global

Nova pesquisa global acessível no topo ou por `Ctrl+K`.

Pesquisa em:
- Feiras;
- Projetos;
- Trabalhadores;
- Fornecedores;
- Viagens;
- Custos;
- Faturas;
- RFQs;
- Documentos.

## Documentos

A Central de Documentos da Feira aceita drag & drop de vários ficheiros.

Limite mantido: 25 MB por ficheiro.

## Operações em massa

Equipa:
- pesquisa;
- apenas pessoas relevantes para adicionar/remover;
- selecionar todos os visíveis;
- limpar seleção.

Viagens:
- selecionar todos;
- apenas pendentes;
- limpar;
- confirmar todos de uma vez.

## Validações

Foram reforçadas validações de:
- sequência das datas da Feira;
- início/fim de alojamento;
- início/fim de viagem;
- viagem sem passageiros;
- Projeto sem Feira/nome;
- proteção contra eliminação de Projeto com dependências.

## Estados vazios

Os principais cartões passam a explicar a ação seguinte em vez de mostrar apenas “Sem dados”.

## Testes

- API / SQLite: PASS;
- migração: PASS;
- backup completo: PASS;
- operações: PASS;
- arquivo: PASS;
- edição direta: PASS;
- pesquisa global: PASS;
- drag & drop: PASS;
- validação de datas: PASS;
- mobile 390 px: sem overflow global;
- 0 page errors / 0 console errors.
