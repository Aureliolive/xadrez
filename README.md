# Xadrez

Jogo de xadrez para o navegador, contra o computador ou entre duas pessoas no mesmo aparelho.

## Como jogar

Baixe o repositório e abra o arquivo `index.html` no navegador. Não é preciso instalar nada.

Para mover, arraste a peça ou clique nela e depois na casa de destino. Pelo teclado, use Tab para chegar ao tabuleiro, as setas para andar e Enter para escolher.

## O que tem

- Regras completas: roque, en passant, promoção, xeque-mate e afogamento
- Empate automático por repetição tripla, 50 lances ou falta de peças para dar mate
- Computador em três níveis: fácil, médio e difícil
- Lances anotados em português (R, D, T, B, C)
- Desfazer lance e girar o tabuleiro
- Partida salva no navegador, para continuar depois
- Funciona no celular e segue o tema claro ou escuro do sistema

## Código

| Arquivo | Conteúdo |
| --- | --- |
| `js/motor.js` | Regras do jogo e escolha dos lances do computador |
| `js/jogo.js` | Tabuleiro, partida e botões |
| `js/pecas.js` | Desenho das peças |
| `estilo.css` | Aparência |
| `testes/motor.test.js` | Testes das regras |

Para rodar os testes (Node 18 ou mais recente):

```
npm test
```
