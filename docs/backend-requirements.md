# Requisitos de backend

## Chat

| Rota | Autorização e resposta |
| --- | --- |
| `DELETE /chat/conversations/:conversationId/messages/:messageId` | Permitir apenas ao autor autenticado que participa da conversa. Verificar que a mensagem pertence à conversa e devolver `{ success: true }` após apagar. |
| `DELETE /chat/conversations/:conversationId/messages` | Permitir apenas a participantes autenticados. Limpar a conversa só para quem fez o pedido. Retornar `{ success: true, data: { clearedThroughMessageId } }`, usando o último ID abrangido ou `0` quando vazia. |

As consultas por mensagem e conversa precisam respeitar exclusões e o limite persistido de limpeza por participante. Mensagens novas que chegam após a limpeza continuam visíveis. As duas operações devem ser seguras para repetição. Rejeite identificadores fora da conversa e nunca apague mensagens para outra pessoa na operação de limpeza.
