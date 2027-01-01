# Arquitetura

```
Navegador ── proxy.ts (CSP com nonce, porta de entrada)
   ├─ páginas (Server Components) ── queries / admin-queries ─┐
   ├─ Server Actions ── validação Zod ── permissão ── domínio ├─ PostgreSQL
   └─ Route Handlers (calendário, dados, relatório, saúde) ───┘
Agendadores ── /api/cron/tick ── tick() ── avisos + fila de e-mail ── SMTP ou Resend
```

| Pasta | Responsabilidade |
|---|---|
| `src/server` | Regras de negócio, autenticação, permissões, e-mail, agendador |
| `src/actions` | Server Actions: validam, autorizam e chamam `server` |
| `src/lib` | Funções puras: datas, calendário, WhatsApp, planta, validação |
| `src/components`, `src/app` | Interface e rotas |
| `src/db`, `drizzle` | Esquema e migrações |

## Decisões

| Decisão | Motivo |
|---|---|
| Drizzle em vez de Prisma | A regra central depende de restrições de exclusão do PostgreSQL; as migrações são SQL revisável, sem motor binário no serverless |
| Conflitos barrados no banco (`EXCLUDE USING gist`) | Vale mesmo com requisições simultâneas ou acesso fora da aplicação |
| Caminho até a vaga em `src/lib/route.ts`, calculado da planta | As folhas 102 e 104 mostram as entradas de veículos, os corredores e a rampa; vaga fora das plantas não ganha animação. O link `/chegar/…` é assinado e só mostra o trajeto: não consulta nem cancela a reserva |
| Uma vaga por pessoa no mesmo período, em cada condomínio | Conferido ao reservar, com trava por pessoa; visitante sem conta é reconhecido pelo contato, então outro contato não é detectado |
| Sessão no banco, não JWT | Permite revogar na hora: suspensão, troca de senha, perda de aparelho |
| Conta criada só após o código | Não acumula cadastros de e-mails alheios |
| Links derivados por HMAC | O token não fica no banco; trocar a versão do link invalida o anterior |
| Avisos com chave única e fila de e-mail persistente | O agendador pode atrasar, repetir ou rodar em paralelo sem duplicar |
| 3D carregado sob demanda | O mapa da garagem sempre abre na planta, com botão para o 3D. A planta 2D cobre falta de WebGL, movimento reduzido e leitores de tela |

## Dados

`condominiums → blocks → apartments`, `spots`, `releases` (período oferecido), `reservations` (utilização) e `ratings`.
Chaves compostas com `condominium_id` impedem referência entre condomínios. `audit_logs` só aceita inserção.
Datas são gravadas em UTC e exibidas em `America/Sao_Paulo`.

Situação da vaga: verde disponível, vermelho ocupada, amarelo liberação futura, azul reservada, cinza inativa. Sempre acompanhada de texto ou ícone.

## Permissões

Catálogo `recurso.ação` em `src/lib/permissions.ts`. O papel é lido do banco a cada requisição, então a mudança vale na hora.
`scope()` restringe consultas ao condomínio; `assertGrantable()` impede conceder o que não se tem; o último superadministrador é protegido.

## Agendador

`tick()` avisa início e término, encerra utilizações, abre avaliações, envia a fila de e-mails e aplica a retenção. Dois gatilhos:

1. Vercel Schedules a cada 15 minutos (`vercel.json`); no plano Hobby, cada execução pode atrasar até 15 minutos.
2. O próprio tráfego do site, no máximo uma vez por minuto.

Os lembretes do arquivo `.ics` tocam no aparelho da pessoa e não dependem de nada disso.
