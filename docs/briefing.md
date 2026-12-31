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
2. A administração autoriza o vínculo.
3. O morador libera a vaga e envia o link pelo WhatsApp.
4. O visitante confere, aceita as regras e confirma.
5. Ambos são avisados do início e do término e podem se avaliar uma vez.

## Lido na prancha FL.102 R03

- Scenario Campolim, Rua Francisco Rodrigues, Parque Campolim, Sorocaba/SP; planta do térreo.
- 63 vagas numeradas (01 a 63, portes P, M e G; 11 a 13 acessíveis), 4 de visitantes e 1 externa acessível: 68.
- Cores turquesa e grafite, origem da paleta.

## Não consta na prancha

- Quais vagas pertencem a quais apartamentos, nem a relação de blocos e unidades: são cadastrados no painel.
- A planta do primeiro pavimento de garagem, citado apenas na tabela de níveis. Essas vagas entram manualmente e não aparecem no 3D.

O PDF não está neste repositório. `src/lib/plan.ts` contém somente a posição e o número das vagas.
