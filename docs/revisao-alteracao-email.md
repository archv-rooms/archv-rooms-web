# Revisão do fluxo de alteração de e-mail

Revisão da [issue #51](https://github.com/archv-rooms/archv-rooms-web/issues/51) sobre o Angular `dde21a9`, o Express `14c874c` e o NestJS `3922b82`. O teste usou o build Angular em Edge headless, o Express em loopback e um PostgreSQL 17 novo com as oito migrações aplicadas. As mensagens do Brevo foram capturadas localmente e a identidade Google foi simulada no callback do Passport. Os dados eram fictícios.

## Resultados do Express

- A solicitação guarda o endereço pendente e mantém o e-mail ativo até a confirmação. A confirmação normaliza o endereço e preserva o ID e a bio da conta. O login por e-mail funciona com o novo endereço depois da confirmação.
- Senha incorreta, endereço inválido, endereço igual ao atual e endereço já ocupado são rejeitados. Uma falha simulada de envio devolve HTTP 502 e limpa a solicitação pendente.
- O token fica no banco como hash. Solicitar outro link invalida o anterior. Cancelar ou expirar o link impede a confirmação, e um link usado em sequência é rejeitado na segunda tentativa.
- Uma conta Google simulada sem senha recebe HTTP 403 ao solicitar a troca.

## Problemas reproduzidos

| Impacto | Comportamento observado | Onde investigar |
| --- | --- | --- |
| A pessoa perde a sessão ao digitar a senha atual incorretamente. | O Express devolve HTTP 401. O Angular remove o token e redireciona ao login, antes que o aviso do formulário fique visível. | [Interceptor de autenticação](../src/app/core/interceptors/auth.interceptor.ts) e [formulário de perfil](../src/app/features/profile/profile.component.html) |
| A tela de confirmação permanece em carregamento. | Em uma janela sem sessão, a página continuou mostrando “Confirmando novo e-mail…” após HTTP 400 para link cancelado e após HTTP 200 para link válido. Depois do HTTP 200, o novo endereço apareceu ao recarregar o perfil. | [Componente de confirmação](../src/app/features/confirm-email-change/confirm-email-change.component.ts) |
| A associação com Google pode resolver outra conta após uma mudança de endereço. | O callback simulado devolveu IDs internos diferentes para o mesmo ID de provedor com dois endereços. O Express procura a conta pelo e-mail do Google e do GitHub. | [Estratégias Passport](https://github.com/archv-rooms/archv-rooms-service/blob/14c874c2e72a6c27deb819266238da0ad3942bc2/src/config/passport.js), [identificador estável no Google OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect) |

## Pendências de integração

- A confirmação e a limpeza após falha de envio atualizam a conta pelo ID, depois de consultar o estado da solicitação. O trecho merece um teste de concorrência para verificar troca, cancelamento e confirmação sobrepostos. [Controlador do Express](https://github.com/archv-rooms/archv-rooms-service/blob/14c874c2e72a6c27deb819266238da0ad3942bc2/src/controllers/userController.js)
- O `develop` do NestJS ainda precisa do contrato de solicitação, cancelamento e confirmação e da migração correspondente para oferecer paridade com o Express. [Árvore revisada do NestJS](https://github.com/archv-rooms/archv-service-nest/tree/3922b82875f289b4490b4cb7933dc88790fe4443)
- A entrega real do Brevo e os redirecionamentos reais do Google e do GitHub dependem de um ambiente com credenciais próprias de teste.
