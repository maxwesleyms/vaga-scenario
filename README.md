# Vagas OneVolt

Compartilhamento temporário de vagas entre moradores e visitantes de condomínios.
O morador libera a vaga por um período, envia o link pelo WhatsApp e o visitante confirma sem criar conta.

Next.js 16 · React 19 · TypeScript · Tailwind 4 · Three.js · PostgreSQL · Drizzle

## Rodar localmente

Requer Node 22+ e PostgreSQL 15+ com a extensão `btree_gist`.

```bash
npm ci
cp .env.example .env.local
```

Preencha `DATABASE_URL`, `APP_SECRET`, `APP_URL=http://localhost:3000` e `EMAIL_TRANSPORT=file` (os e-mails ficam em `.mail/`). Depois:

```bash
npm run db:migrate
npm run dev
```

O superadministrador (`SUPERADMIN_EMAIL`) entra pela primeira vez em `/primeiro-acesso`: recebe um link por e-mail, confirma um código e define a própria senha. Não há senha padrão.

## Verificações

```bash
npm run lint && npm run typecheck && npm test && npm run build && npm run test:e2e
```

## Documentação

| Documento | Conteúdo |
|---|---|
| [Briefing](docs/briefing.md) | Objetivo, perfis, fluxos e o que foi lido na planta |
| [Arquitetura](docs/arquitetura.md) | Decisões técnicas, dados, permissões, agendador |
| [Identidade visual](docs/identidade-visual.md) | Logotipo, cores, tipografia, componentes, 3D |
| [Segurança e LGPD](docs/seguranca-lgpd.md) | Controles, revisão de segurança, riscos aceitos |
| [Implantação](docs/implantacao.md) | Vercel, banco, e-mail, DNS, agendador, backup |
| [Testes](docs/testes.md) | O que é testado e o que ainda não foi |
