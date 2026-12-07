# Requisitos de backend

## Histórico de jogos

| Rota | Contrato |
| --- | --- |
| `GET /sessions/history` | Retornar `visibility: 'public' \| 'private'` e `featured: boolean` em cada sessão do usuário autenticado. |
| `PATCH /sessions/history/:id` | Aceitar `visibility` ou `featured`. Retornar `{ success: true, data: { session: { id, visibility, featured } } }` após gravar. |
| `DELETE /sessions/history/:id` | Remover a sessão do histórico e deixar de expô-la em leituras públicas. Retornar `{ success: true }` após gravar. |
| `GET /leaderboard/profile/:username` | retornar `data.featuredGames` como uma lista de `{ gameId, gameName, visibility: 'public' }`, deduplicada por jogo. |

Autorize alterações apenas ao dono da sessão. Tornar a sessão privada remove o destaque na mesma operação. Rejeite tentativas de destacar sessões privadas. O servidor deve excluir sessões privadas ou removidas de respostas destinadas a outras pessoas, incluindo `GET /leaderboard/history`, o perfil público e `GET /friends/activity`. Os dados privados ficam restritos ao titular nas consultas autenticadas. A interface só atualiza os rótulos e a lista após confirmação da API.
