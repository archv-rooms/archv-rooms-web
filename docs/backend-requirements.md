# Requisitos de backend

## Nome de exibição

As duas rotas existentes recebem o nome de exibição como `name`.

| Rota | Campo do corpo JSON | Comprimento após normalizar |
| --- | --- | --- |
| `POST /auth/register` | `name` do cadastro | 3 a 40 |
| `PATCH /user/name` | `name` do usuário autenticado | 1 a 40 |

Valide que `name` é uma string. Aplique `name.trim().replace(/\s+/g, ' ')` antes de validar o comprimento e gravar o nome. Conte os pontos de código Unicode com `Array.from(nameNormalizado).length`, incluindo os espaços internos que restarem. Por exemplo, `  Ana   Maria  ` vira `Ana Maria` e tem 9 caracteres.

Rejeite valores inválidos com o erro de validação da API (`4xx` e `message`) e preserve o formato das respostas atuais. Em `PATCH /user/name`, devolva o nome gravado em `data.name` e mantenha a atualização restrita ao usuário autenticado.
