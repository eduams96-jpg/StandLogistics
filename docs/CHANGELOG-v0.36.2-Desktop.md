# v0.36.2 Desktop — Modo local sem login

## Alterado

- o Electron Desktop abre diretamente, sem ecrã de login;
- deixa de ser necessário criar ou conhecer uma password para usar o PC principal;
- primeiro arranque vai para Configuração inicial e não para criação de conta;
- rodapé mostra **Modo local** e o botão **Sair** é escondido no Desktop;
- gestão de utilizadores e alteração de password ficam escondidas enquanto o modo local estiver ativo;
- Definições identifica explicitamente **Modo local sem login — ATIVO**;
- após restaurar um backup, o Desktop volta a autenticar-se automaticamente em vez de pedir login.

## Segurança

A API não ficou anónima. O Electron pede uma sessão técnica Admin através de `/api/auth/desktop`, disponível apenas em modo Desktop e apenas para chamadas loopback. Todos os endpoints operacionais continuam a exigir Bearer token. O login/multiutilizador permanece no código para futura reativação.
