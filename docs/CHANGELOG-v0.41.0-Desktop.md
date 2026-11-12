# Stand Logistics v0.41.0

## v0.41.0 — estabilização operacional

Ronda de auditoria e correções com arquitetura modular e schema 3 preservados.

- Atualizador com diário durável, recuperação de interrupções, verificação de arranque e rollback automático com reinício da versão anterior.
- Setup Windows com instalação limpa e por cima, confirmação de arranque, recuperação pelo atalho e desinstalação que preserva os dados.
- Preparação de Feiras calculada pela mesma regra na interface e backend; critérios não aplicáveis e bloqueios críticos explícitos no dossier.
- Datas e horas nas fases, cobertura e conflitos de equipa, documentos associados, categorias orçamentadas e coerência de valores arquivados.
- Formulários essenciais protegidos contra duplo envio; erros preservam os campos e permitem repetir. Foco e ações do dossier corrigidos.
- Pesquisa sem dependência de acentos, perfis e vistas operacionais sem Feiras inativas, SMTP com prazos limite e automações protegidas contra sobreposição e reenvio incerto.
- Suite completa, E2E, simulação de três anos, soak de 30 minutos e testes reais de Setup/update/rollback. Evidência atual em `docs/validation-v0.41.0`.

**Se tens a v0.40.0, usa o Setup v0.41.0.** Para a v0.40.2 original, usa o Setup ou o ZIP de transição: o seu botão original não confirma corretamente o novo arranque. O `.slupdate` tem versão mínima 0.40.2. Consulta `docs/VALIDACAO-v0.41.0.md` e `docs/ATUALIZACOES-E-INSTALACAO.md`.

