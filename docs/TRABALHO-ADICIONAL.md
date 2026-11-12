Estas correções foram integradas e validadas na v0.41.1, em 7 de outubro de 2026. Ver VALIDACAO-v0.41.1.md. O texto abaixo é o registo histórico de desenvolvimento de 6 de outubro.

# Trabalho adicional após a v0.41.0

6 de outubro de 2026. Alterações numa cópia de desenvolvimento; os cinco entregáveis estáveis da v0.41.0 mantêm os hashes publicados. A identificação da cópia de trabalho continua 0.41.0; esta ronda não publicou uma nova versão.

## Correções concretas

1. **Validação de pacotes coerente entre backend e updater.** O backend aceitava conteúdo Base64 com texto extra, padding inválido e outras representações não canónicas; o helper tinha uma regra diferente. Os testes reproduziram a falha antes da alteração. Ambos passam agora a recusar conteúdo malformado. A UI mostra uma mensagem legível; um pacote válido já selecionado permanece intacto se o seguinte for inválido. Ficheiros de tamanho zero continuam aceites.
2. **Caminhos Windows no updater.** O helper aceitava caracteres de controlo que o backend já recusava. O teste reproduziu o problema; a validação nativa passou a recusar esses caminhos.
3. **Guardar SMTP e utilizadores.** Os formulários passam a usar a proteção comum de gravação: um só pedido por tentativa, erro visível, campos mantidos, botões reativados e repetição possível. O teste atravessa a interface, API e persistência real, incluindo proteção da password SMTP pelo Windows.

## Cobertura adicional

- **86 testes da suite passaram**, nenhum falhou, depois das alterações.
- **174 ficheiros JS/MJS/CJS e 133 referências relativas**, sem problemas de sintaxe/import.
- **12 testes nativos principais**, mais seis subcasos de conteúdo malformado; `go vet` passou. Helper Linux recompilado, sem execução Linux.
- E2E das 19 áreas e rejeição de pacote pela interface: o pacote válido já selecionado permanece igual, o botão de instalação continua disponível e o backend permanece saudável.
- E2E SMTP e utilizadores: falha 503 e repetição, duplo clique sem pedidos duplicados, campos preservados e um único utilizador criado. A password SMTP é guardada de forma protegida. **Nenhum email externo foi enviado.**
- Setup estável v0.41.0 real: HTTP 503, checksum em falta, conteúdo corrompido e transferência interrompida. Cada falha termina com erro; todos os bytes do programa e dos ficheiros pessoais da fixture permanecem iguais, o registo Windows permanece igual e não fica marcador de atualização. A fixture contém o payload completo; este teste não substitui os testes anteriores de instalação com a aplicação aberta.
- Novo helper compilado: atualização normal para uma versão **sintética 0.41.1 de teste**, bytes e conjunto instalado completos iguais, preservação de registos/anexo, rollback com bytes completos iguais e arranque saudável. Esta versão sintética não foi publicada.
- Falha deliberada de arranque e helper terminado na fase `prepared`: rollback automático e recuperação no próximo arranque, bytes anteriores iguais e dados preservados.

## Estado e próximos trabalhos úteis

Código em `work/followup/StandLogistics_Development`; resultados reproduzíveis em `docs/validation-followup`. O manifest de alterações acompanha os testes. A entrega estável continua a ser a v0.41.0 já fornecida; as correções desta ronda estão preparadas para a próxima entrega, que deve gerar novamente os pacotes e repetir os seus testes de aceitação.

Sem acesso à operação real, continuam úteis testes de backup/restauro sob interrupção e bloqueio de ficheiros, validação de importações legadas e mais E2E de edição, cancelamento e permissões. A validação com os teus dados e o teu fornecedor de email permanece dependente desse contexto; os testes controlados realizados estão identificados acima.
