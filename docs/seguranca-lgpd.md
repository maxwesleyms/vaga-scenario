# Segurança e LGPD

## Controles

| Tema | Implementação |
|---|---|
| Senhas | Argon2id (19 MiB, 2 iterações), mínimo de 10 caracteres e recusa das mais previsíveis |
| Códigos | 6 dígitos, 10 minutos, uso único, 5 tentativas, guardados como HMAC |
| Sessão | Token aleatório com só o hash no banco; cookie `__Host-`, HttpOnly, Secure, SameSite; 12 h ou 30 dias em aparelho confiável; revogável |
| Força bruta | Limites por IP, conta e e-mail, no banco |
| Enumeração | Mesma resposta para e-mail existente ou não |
| Isolamento | Filtro por condomínio nas consultas e chaves compostas no banco |
| XSS | CSP com nonce por requisição, escape do React |
| CSRF | SameSite e verificação de origem das Server Actions |
| Injeção | Consultas parametrizadas, entradas validadas com Zod |
| Dados do visitante | Contato e placa cifrados com AES-256-GCM; cada consulta fica na auditoria |
| Logo do condomínio | PNG, JPG ou WebP conferidos pelo conteúdo (SVG vira PNG no aparelho), até 300 KB, guardado no banco; troca exige permissão no condomínio e fica na auditoria |
| Segredos | Só no servidor; `APP_SECRET` origina chaves separadas por finalidade |
| Supabase | RLS ativo sem políticas: a API pública não lê as tabelas |

## LGPD

- Coleta mínima; e-mail opcional ao visitante, com consentimento próprio.
- Prazo de retenção por condomínio; depois, o visitante é anonimizado.
- Exportação e exclusão em **Conta**; solicitações com protocolo em `/lgpd`; atendimento em `/admin/lgpd`.
- Cookies apenas essenciais. Sem rastreadores.
- Nome do controlador e e-mail de privacidade são definidos em `/admin/configuracoes`. **Preencha antes de abrir ao público.**
- Política e termos são minutas funcionais e precisam de revisão jurídica.

## Revisão antes da publicação

Conferido em código e por teste automático: isolamento, escalada de privilégio, reutilização de códigos, disputa simultânea, links adulterados, imutabilidade da auditoria, cabeçalhos e CSP. Não foi feito teste de invasão independente.

`npm audit`: 4 avisos moderados, todos na ferramenta de desenvolvimento `drizzle-kit`; não vão para produção.

## Riscos conhecidos

- **Bloqueio por terceiros.** Quem souber um e-mail pode esgotar o limite de códigos (5/h) ou de logins (40/h) e atrasar o acesso do dono.
- **O link é a credencial.** Quem o receber pode confirmar a vaga enquanto estiver livre. Para mais controle, exija aprovação do morador.
- **Troca de `APP_SECRET`** encerra sessões e links e torna ilegíveis contatos já cifrados. Guarde cópia em cofre de senhas.
- **Repositório público.** Expõe a disposição das vagas e o endereço do empreendimento. Avalie torná-lo privado; nesse caso, os minutos do GitHub Actions passam a contar na franquia.
- Cifra em disco e backup dependem do provedor do banco.
