# Requisitos de backend

## Doação ao grupo Archv

`POST /donation` continua recebendo `amount`, `name` e `email` e devolve `data.initPoint` com o link HTTPS oficial do checkout configurado para o grupo. A interface converte esse link em QR Code localmente. Mantenha chaves e dados de conta fora da resposta.

Confirme o pagamento no servidor com o provedor antes de marcar a doação como paga ou enviar o e-mail de confirmação. Criação do checkout, abertura do link e retorno do navegador são etapas anteriores à confirmação. Garanta que notificações repetidas do provedor produzam uma única confirmação por pagamento.
