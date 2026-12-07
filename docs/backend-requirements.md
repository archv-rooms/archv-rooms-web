# Requisitos de backend

## Administração de usuários

| Rota | Contrato |
| --- | --- |
| `GET /admin/users/:id/management` | Retornar `{ success: true, data: { id, totalPlayedSeconds, activePlanId, status, revision } }` para um administrador autorizado. |
| `PATCH /admin/users/:id/management` | Aceitar `reason`, `revision` e ao menos um de `totalPlayedSeconds`, `activePlanId` ou `status`. Após gravar, devolver `{ success: true, data: { user, auditId } }`, com `user` no formato da leitura e `auditId` como string. Retornar `409` se a revisão enviada estiver desatualizada. |
| `GET /plans` | A interface usa a lista atual de planos para selecionar um plano válido. |

`totalPlayedSeconds` é um inteiro seguro não negativo. `activePlanId` é um ID válido ou `null` para remover o plano. `status` aceita `active` ou `suspended`, sem alterar role ou revogar banimentos. O motivo é obrigatório e tem até 200 caracteres após `trim()`. Derive o autor da sessão autenticada. Valide permissões no servidor e grave a alteração e seu registro de auditoria como uma operação atômica.

Nas ações atuais de promoção ou revogação de role, banimento, desbanimento e exclusão (`PATCH /admin/users/:id/role`, `POST /admin/users/:id/ban`, `POST /admin/users/:id/unban` e `DELETE /admin/users/:id`), registre autor, alvo, ação, data e motivo quando coletado. Em alterações de plano, status, role ou senha, registre a mudança de forma adequada à ação. Qualquer eventual fluxo de senha deve registrar apenas que a ação ocorreu. Mantenha senhas, hashes e tokens fora de respostas e da auditoria.
