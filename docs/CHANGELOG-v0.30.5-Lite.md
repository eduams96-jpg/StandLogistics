# Changelog — v0.30.5 Lite

## Trabalhadores
Nova gestão centralizada de pessoas com:
- vínculo;
- empresa;
- função;
- contacto;
- CC;
- Passaporte;
- validade;
- arquivo;
- perfil individual;
- ficheiros;
- Feiras;
- viagens;
- documentos.

## Documentação
Centro transversal de controlo documental com estados derivados e documentos adicionais.

## Viagens
Gestão de Voo Ida, Voo Volta e Aluguer de Carro com estado individual por passageiro.

## Fornecedores
CRUD, categorias, preferencial, rating, arquivo, histórico financeiro e ficheiros.

## Financeiro
Orçamento / Adjudicado / Gasto com filtros por Feira e gestão de budgets/costs.

## Compras & Faturas
Pedidos de orçamento, propostas, adjudicação e lifecycle financeiro de faturas.

A adjudicação gera a linha de custo correspondente.

Uma fatura Validada/Paga transforma essa linha em Gasto. Ao recuar para Recebida/Aguardando, regressa a Adjudicado com o valor original.

## Testes
- API Lite real: passou;
- smoke geral: passou;
- migração v0.20.65: passou;
- complete backup com binários: passou;
- UI dos novos módulos: 0 page errors / 0 console errors;
- mobile 390 px: sem overflow global;
- RFQ → custo: passou;
- Fatura → Gasto → rollback: passou.
