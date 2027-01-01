# Briefing

**Problema.** Vagas ficam ociosas enquanto visitantes não têm onde parar, e a combinação informal gera conflito.
**Solução.** O morador libera a vaga por um período e envia um link. A primeira pessoa que confirma fica com ela.
**Tom.** Direto e calmo; ninguém deve precisar de manual.

## Perfis

| Perfil | Pode |
|---|---|
| Superadministrador | Tudo, em todos os condomínios |
| Administrador do condomínio | Estrutura, vagas, regras, moradores, reservas e relatórios do próprio condomínio |
| Morador | Liberar as vagas vinculadas a ele, compartilhar, reservar vagas de vizinhos, avaliar |
| Visitante | Confirmar pelo link, sem conta; cancelar, pôr na agenda e avaliar |

## Fluxo principal

1. O morador se cadastra, confirma o código do e-mail e informa apartamento e vaga.
2. A administração autoriza o vínculo. No primeiro acesso, o morador aponta no mapa 3D (ou pelo número) a vaga do apartamento.
3. O morador libera a vaga e envia o link pelo WhatsApp.
4. O visitante confere, aceita as regras e confirma.
5. Ambos são avisados do início e do término e podem se avaliar uma vez.

## Lido na prancha FL.102 R03

- Scenario Campolim, Rua Francisco Rodrigues, Parque Campolim, Sorocaba/SP; planta do térreo.
- 63 vagas numeradas (01 a 63, portes P, M e G; 11 a 13 acessíveis), 4 de visitantes e 1 externa acessível: 68.
- Cores turquesa e grafite, origem da paleta.

## Lido na prancha FL.104 R05

- 36 vagas numeradas no segundo piso (64 a 99), academia, quadra de squash e a rampa de acesso.

## Acesso de veículos

- As folhas mostram duas entradas e saídas de veículos na Rua Francisco Rodrigues, cada uma com portão motorizado. De frente para o prédio, a da esquerda dá no térreo; a da direita, na rampa do 2º piso.
- O sentido de circulação interno não consta. A animação usa o caminho mais direto pelos corredores e avisa que é ilustrativa.

## Não consta na prancha

- Quais vagas pertencem a quais apartamentos, nem a relação de blocos e unidades: são cadastrados no painel.

O PDF não está neste repositório. `src/lib/plan.ts` contém somente a posição e o número das vagas.

## Escolha da vaga no primeiro acesso

- É um assistente em tela cheia, uma pergunta por passo: início, piso, vaga (repetidos para cada vaga) e confirmação. Nada é gravado antes de confirmar.
- A administração define quantas vagas cada apartamento tem: um padrão ao criar o condomínio e exceções em Apartamentos (0 a 10). O morador escolhe todas antes de confirmar. Se o número aumentar depois, ele é chamado a escolher só as que faltam.
- A vaga é do apartamento: todos os moradores autorizados da unidade veem e podem liberar. Qualquer um deles pode alterar, cancelar e responder pedidos de uma liberação feita pelo outro; os demais são avisados. O período só muda enquanto ninguém reservou. Avaliar quem usou continua com quem liberou.
- É única por apartamento e vale na hora. Depois dela, só a administração altera, em Vagas, onde também pode liberar uma nova escolha.
- A administração é avisada de cada escolha e deve conferir: o sistema não tem como saber se o morador apontou a vaga certa.
- Só aparecem como livres as vagas de morador, ativas e sem vínculo. Visitante e PCD ficam com a administração. O mapa nunca diz de quem é uma vaga.
- "Depois" adia por 12 horas. "Não tem vaga" também conta como escolha.
- Se a administração já ligou uma vaga ao apartamento, a pergunta não aparece.
- Segundo piso: transcrito da folha 104 (R05), "Planta 1º Pavimento", cota 103,73. São 36 vagas, 64 a 99, com acesso pela rampa de 15,91 m (20,30%). No sistema ele aparece como "2º piso", como os moradores o chamam.
- Outros andares, sem planta, podem ser cadastrados em lote; a disposição no mapa é ilustrativa e identificada como tal. A altura do apartamento na torre também é ilustrativa.
