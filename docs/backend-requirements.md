# Requisitos de backend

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
