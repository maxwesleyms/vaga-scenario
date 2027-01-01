# Implantação

O projeto `vagas-cenario` já existe na Vercel (Node 22, região São Paulo), com o domínio registrado e as variáveis `APP_URL`, `SUPERADMIN_EMAIL`, `EMAIL_FROM` e `EMAIL_TRANSPORT=smtp` em produção. Faltam os passos abaixo.

## 0. Conectar o repositório

Projeto → **Settings** → **Git** → **GitHub**: instale o aplicativo da Vercel e escolha `vaga-scenario`. A cada envio à branch de produção, a Vercel publica. Confira em **Settings** → **Environments** → **Production** qual é essa branch: ela precisa ser a que contém o código.

## 1. Banco (Neon, plano gratuito)

Na Vercel: projeto → **Storage** → **Neon** → plano **Free**, região **São Paulo**, conectado ao ambiente **Production**. A integração cria `DATABASE_URL` e `DATABASE_URL_UNPOOLED`.
Supabase também serve: use a URL do *pooler* em `DATABASE_URL` e a direta em `DATABASE_URL_UNPOOLED`.

Refaça o deploy de produção: as migrações rodam no build (`vercel-build`) e só em produção.

## 2. Variáveis

| Variável | Valor |
|---|---|
| `APP_URL` | `https://vagas.onevolt.com.br` |
| `APP_SECRET` | `openssl rand -base64 48` |
| `CRON_SECRET` | `openssl rand -hex 32` |
| `SUPERADMIN_EMAIL` | `suporte@onevolt.com.br` |
| `EMAIL_FROM` | `Vagas OneVolt <no-reply@onevolt.com.br>` |
| `EMAIL_TRANSPORT` | `smtp` ou `resend` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | Do provedor de e-mail |
| `RESEND_API_KEY` | Só com `resend` |

Marque segredos como *Sensitive*. Não os envie por chat nem os coloque no repositório.
Não ligue o banco de produção ao ambiente *Preview*.

## 3. E-mail

Com SMTP, use a caixa `no-reply@onevolt.com.br` já existente. No iCloud: `smtp.mail.me.com`, porta 587, usuário igual ao endereço principal do iCloud e uma senha específica de app (a senha normal é recusada com erro 535). Com Resend, verifique o domínio no painel deles.
No DNS, confira **SPF** (um único registro, incluindo o provedor), **DKIM** (chave dada pelo provedor) e **DMARC**, por exemplo `_dmarc` TXT `v=DMARC1; p=none; rua=mailto:suporte@onevolt.com.br`, endurecendo depois.

Sem e-mail configurado, cadastro, primeiro acesso e recuperação mostram um aviso e não prosseguem.

## 4. Domínio

Projeto → **Settings** → **Domains** → `vagas.onevolt.com.br`. No DNS de `onevolt.com.br`, crie o CNAME `vagas` apontando para `135044c401ab9963.vercel-dns-017.com.` (se a Vercel exibir outro destino, vale o dela). O HTTPS é emitido sozinho.

Troca de domínio (`vagascenario` → `vagas`), nesta ordem: 1) criar o CNAME; 2) com o endereço novo abrindo, mudar `APP_URL` e publicar de novo; 3) redirecionar o domínio antigo para o novo, para os links já enviados continuarem valendo. Mudar `APP_URL` antes do DNS quebra os links de e-mail e WhatsApp.

## 5. Avisos a cada 15 minutos

Já configurados em `vercel.json` (Vercel Schedules) e ativos a cada deploy de produção. Dependem só de `CRON_SECRET`, que a Vercel envia sozinha à rota `/api/cron/tick`. No Hobby, 15 minutos é o menor intervalo e cada execução pode atrasar até 15 minutos.

## 6. Primeiro acesso e conferência

1. `/api/saude` deve responder `{"banco":true,"email":true}`.
2. Em `/primeiro-acesso`, informe `suporte@onevolt.com.br`, abra o link recebido, confirme o código e crie a senha.
3. Em `/admin/configuracoes`, preencha controlador e e-mail de privacidade.
4. Cadastre condomínio, blocos e apartamentos; em **Vagas**, importe a planta.
5. Faça um ciclo real: liberar, enviar pelo WhatsApp, confirmar em outro celular, conferir e-mail e agenda.

## Limites dos planos gratuitos

- **Vercel Hobby** é restrito a uso [pessoal ou não comercial](https://vercel.com/legal/terms). Uso pela administração, por empresa ou com cobrança pode exigir o Pro. Confirme com a Vercel.
- **Neon Free** tem [cota mensal de computação](https://neon.com/pricing) e suspende o banco após 5 minutos parado; o primeiro acesso seguinte demora um pouco mais. Avisos a cada 15 minutos usam por volta de 60 das 100 CU-horas mensais (estimativa com 0,25 CU); intervalos menores podem esgotar a cota e suspender o banco. Acompanhe o painel no primeiro mês.

## Backup e retorno

O histórico de restauração do Neon Free é curto (horas). Faça também uma cópia semanal, guardada cifrada:

```bash
pg_dump "$DATABASE_URL_UNPOOLED" -Fc -f vagas.dump
```

Para voltar uma versão: Vercel → **Deployments** → **Instant Rollback**. As migrações só avançam; antes de uma que remova dados, faça a cópia.
