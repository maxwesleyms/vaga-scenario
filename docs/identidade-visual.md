# Identidade visual

**Logotipo.** Um “V” cujo braço direito dobra como a demarcação de uma vaga, com um ponto que marca quem ocupa o lugar.
Arquivos: `public/marca/simbolo.svg`, `public/marca/simbolo-negativo.svg`; na interface, `src/components/logo.tsx`; ícone do navegador, `src/app/icon.svg`.
Use com respiro de pelo menos metade da altura do símbolo; não distorça nem troque as cores.

**Logo do condomínio.** Opcional, em `/admin/condominios`. Ocupa o lugar do logotipo no topo do painel, dos passo a passo, do convite, da reserva e da administração, sempre sobre fundo branco. Nas páginas sem condomínio definido (início, entrar) e para quem participa de mais de um, permanece o Vagas OneVolt.

**Tipografia.** Saira Semi Condensed (300 a 500) em títulos e números, lembrando a numeração pintada no piso; Albert Sans em textos. Ambas servidas pelo próprio site.

## Cores

| Uso | Claro | Escuro |
|---|---|---|
| Fundo | `#eef3f3` | `#0c1416` |
| Superfície | `#ffffff` | `#142023` |
| Texto | `#1d2b2f` | `#e6eff0` |
| Marca | `#0b6f7a` | `#5fd0db` |
| Disponível | `#14743d` | `#5bd48c` |
| Ocupada | `#b8272f` | `#ff8a8a` |
| Liberação futura | `#855600` | `#f2c04c` |
| Reservada | `#2456c4` | `#8fb2ff` |
| Inativa | `#5f6b70` | `#98a5a9` |

Fonte única: variáveis em `src/app/globals.css`.

## Componentes

`btn` (primary, quiet, danger, sm), `card`, `input`, `table stack` (vira ficha no celular), etiqueta de situação, diálogo, tutorial guiado. Alvos de toque de 44 px ou mais e foco sempre visível.

## Movimento e 3D

Transições curtas, com significado. A preferência do sistema por menos movimento é respeitada e há um botão próprio; tema e movimento ficam salvos no aparelho.
A garagem 3D usa a geometria da prancha e pode ser trocada pela planta 2D.
