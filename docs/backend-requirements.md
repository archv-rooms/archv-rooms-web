# Requisitos de backend

## Nome de exibição

As duas rotas existentes recebem o nome de exibição como `name`.

| Rota | Campo do corpo JSON | Comprimento após normalizar |
| --- | --- | --- |
| `POST /auth/register` | `name` do cadastro | 3 a 40 |
| `PATCH /user/name` | `name` do usuário autenticado | 1 a 40 |

Valide que `name` é uma string. Aplique `name.trim().replace(/\s+/g, ' ')` antes de validar o comprimento e gravar o nome. Conte os pontos de código Unicode com `Array.from(nameNormalizado).length`, incluindo os espaços internos que restarem. Por exemplo, `  Ana   Maria  ` vira `Ana Maria` e tem 9 caracteres.

Rejeite valores inválidos com o erro de validação da API (`4xx` e `message`) e preserve o formato das respostas atuais. Em `PATCH /user/name`, devolva o nome gravado em `data.name` e mantenha a atualização restrita ao usuário autenticado.

## Nome de exibição em amigos e notificações

O frontend usa `name` como nome de exibição e mantém `username` como identificador nas operações de conta e na leaderboard.

| Rota | Campo no retorno |
| --- | --- |
| `GET /friends` | Adicionar `data[].name` do amigo à resposta atual. O cabeçalho do chat também usa esse campo, inclusive em conversas vazias. |
| `GET /friends/pending` | Adicionar `data[].sender.name` aos convites recebidos. |
| `GET /friends/activity` | Adicionar `data[].user.name` à atividade de cada amigo. |
| `GET /friends/search?q=…` | Manter `data[].name`, que já existe, e incluir o nome de exibição no filtro de `q` para que as pessoas possam buscar pelo nome que veem no site. |
| `GET /notifications` | Adicionar `data[].data.actorName` para `friend_request` e `friend_accepted`, preenchido com `name` da pessoa que enviou ou aceitou o convite. |

Para notificações de amizade e pushes gerados pelo servidor, use o nome de exibição da pessoa nas mensagens. Use texto genérico quando o nome estiver indisponível. Na interface web, notificações antigas já usam texto genérico quando `actorName` está ausente.

## Chat

| Rota | Autorização e resposta |
| --- | --- |
| `DELETE /chat/conversations/:conversationId/messages/:messageId` | Permitir apenas ao autor autenticado que participa da conversa. Verificar que a mensagem pertence à conversa e devolver `{ success: true }` após apagar. |
| `DELETE /chat/conversations/:conversationId/messages` | Permitir apenas a participantes autenticados. Limpar a conversa só para quem fez o pedido. Retornar `{ success: true, data: { clearedThroughMessageId } }`, usando o último ID abrangido ou `0` quando vazia. |

As consultas por mensagem e conversa precisam respeitar exclusões e o limite persistido de limpeza por participante. Mensagens novas que chegam após a limpeza continuam visíveis. As duas operações devem ser seguras para repetição. Rejeite identificadores fora da conversa e nunca apague mensagens para outra pessoa na operação de limpeza.

## Administração de usuários

| Rota | Contrato |
| --- | --- |
| `GET /admin/users/:id/management` | Retornar `{ success: true, data: { id, totalPlayedSeconds, activePlanId, status, revision } }` para um administrador autorizado. |
| `PATCH /admin/users/:id/management` | Aceitar `reason`, `revision` e ao menos um de `totalPlayedSeconds`, `activePlanId` ou `status`. Após gravar, devolver `{ success: true, data: { user, auditId } }`, com `user` no formato da leitura e `auditId` como string. Retornar `409` se a revisão enviada estiver desatualizada. |
| `GET /plans` | A interface usa a lista atual de planos para selecionar um plano válido. |

`totalPlayedSeconds` é um inteiro seguro não negativo. `activePlanId` é um ID válido ou `null` para remover o plano. `status` aceita `active` ou `suspended`, sem alterar role ou revogar banimentos. O motivo é obrigatório e tem até 200 caracteres após `trim()`. Derive o autor da sessão autenticada. Valide permissões no servidor e grave a alteração e seu registro de auditoria como uma operação atômica.

Nas ações atuais de promoção ou revogação de role, banimento, desbanimento e exclusão (`PATCH /admin/users/:id/role`, `POST /admin/users/:id/ban`, `POST /admin/users/:id/unban` e `DELETE /admin/users/:id`), registre autor, alvo, ação, data e motivo quando coletado. Em alterações de plano, status, role ou senha, registre a mudança de forma adequada à ação. Qualquer eventual fluxo de senha deve registrar apenas que a ação ocorreu. Mantenha senhas, hashes e tokens fora de respostas e da auditoria.

## Doação ao grupo Archv

`POST /donation` continua recebendo `amount`, `name` e `email` e devolve `data.initPoint` com o link HTTPS oficial do checkout configurado para o grupo. A interface converte esse link em QR Code localmente. Mantenha chaves e dados de conta fora da resposta.

Confirme o pagamento no servidor com o provedor antes de marcar a doação como paga ou enviar o e-mail de confirmação. Criação do checkout, abertura do link e retorno do navegador são etapas anteriores à confirmação. Garanta que notificações repetidas do provedor produzam uma única confirmação por pagamento.

## Histórico de jogos

| Rota | Contrato |
| --- | --- |
| `GET /sessions/history` | Retornar `visibility: 'public' \| 'private'` e `featured: boolean` em cada sessão do usuário autenticado. |
| `PATCH /sessions/history/:id` | Aceitar `visibility` ou `featured`. Retornar `{ success: true, data: { session: { id, visibility, featured } } }` após gravar. |
| `DELETE /sessions/history/:id` | Remover a sessão do histórico e deixar de expô-la em leituras públicas. Retornar `{ success: true }` após gravar. |
| `GET /leaderboard/profile/:username` | retornar `data.featuredGames` como uma lista de `{ gameId, gameName, visibility: 'public' }`, deduplicada por jogo. |

Autorize alterações apenas ao dono da sessão. Tornar a sessão privada remove o destaque na mesma operação. Rejeite tentativas de destacar sessões privadas. O servidor deve excluir sessões privadas ou removidas de respostas destinadas a outras pessoas, incluindo `GET /leaderboard/history`, o perfil público e `GET /friends/activity`. Os dados privados ficam restritos ao titular nas consultas autenticadas. A interface só atualiza os rótulos e a lista após confirmação da API.
