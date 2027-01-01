# Testes

| Conjunto | Quantidade | Ambiente |
|---|---|---|
| Unidade e integração (Vitest) | 47 | PostgreSQL 16 real |
| Navegador (Playwright) | 23 | Build de produção, celular, tablet e computador |

Cobrem: primeiro acesso, cadastro e códigos, recuperação de senha, permissões, isolamento, conflitos e simultaneidade (20 confirmações, 1 reserva), link do visitante, calendário, avisos sem duplicidade, avaliações, retenção, exportação e anonimização, acessibilidade WCAG A/AA com axe, ausência de rolagem lateral, CSP e funcionamento sem WebGL.

```bash
npm test
```

```bash
npm run test:e2e
```

Precisam de um PostgreSQL local; os endereços padrão estão em `tests/integration/helpers.ts` e `playwright.config.ts`. A CI executa tudo a cada envio.

## Ainda não testado

- Envio por Resend. Por SMTP, o e-mail de primeiro acesso foi enviado em produção e recebido em 01/01/2027; os demais modelos só foram testados em arquivo.
- Gravação do evento dentro do Google Agenda, Outlook e Apple.
- Aparelhos físicos e leitores de tela com pessoas.
- Carga elevada e teste de invasão.
