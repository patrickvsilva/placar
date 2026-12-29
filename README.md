# placar

Placar para celular, com modos simples, vôlei e beach tennis e registro de resultados, que funciona com a tela em pé ou deitada.

**Acesse:** https://patrickvsilva.github.io/placar/

## Como usar

- **Tocar** ou **arrastar para cima** na metade de um time soma 1 ponto.
- **Arrastar para baixo** tira 1 ponto.
- **Segurar** vai tirando pontos, cada vez mais rápido, até você soltar ou o placar chegar a 0.

Os botões no centro da tela:

- **Configurar**: escolhe o tipo de placar (simples, vôlei ou beach tennis), adiciona times e edita o nome e a cor de cada um.
- **Zerar**: zera o placar.
- **Resultados** (troféu): escolhe quem está em quadra, salva o resultado e mostra a classificação.
- **Trocar**: troca os times de lado.

### Vôlei

Set até 10, 12, 15 ou 25 pontos, com 2 de diferença e sem limite de sets. Dá para mudar a pontuação entre os sets. Cada set ganho vale uma vitória, e o placar mostra o total de cada equipe, somando os resultados salvos.

### Beach tennis

Conta pontos (15, 30, 40), games e sets sozinho:

- Game sem vantagem: em 40-40, o próximo ponto decide.
- Set até 6 games com 2 de diferença; em 6-6, tie-break até 7 com 2 de diferença.
- A bolinha ao lado do nome mostra quem saca, inclusive nos tie-breaks. Em **Configurar**, escolha quem começa sacando.
- Formatos:
  - **4 games**: vence quem ganhar 3.
  - **1 set**.
  - **3 sets**: vence quem ganhar 2.
- Em 2 a 2 (4 games) ou 1 a 1 (3 sets), o app pergunta se o desempate é em **super tie-break** até 10 (2 de diferença) ou em mais um **game ou set normal**.

A página [regras.html](regras.html), com link em **Configurar**, explica a contagem.

No vôlei e no beach tennis, **arrastar para baixo** desfaz o último ponto do jogo, em qualquer um dos lados, mesmo que ele tenha fechado um game ou set; **segurar** vai desfazendo. Cada tipo de placar guarda sua própria pontuação.

O placar e a configuração ficam salvos no aparelho. Enquanto o placar está aberto, a tela não apaga. Para instalar, use "Adicionar à tela inicial" no navegador; depois disso funciona também sem internet.

## Desenvolvimento

É HTML/CSS/JS puro, sem build. Para rodar localmente:

```bash
python -m http.server 8000
```

Publicação: GitHub Pages, a partir da branch `main` (raiz). O service worker busca sempre da rede e só usa o cache quando está offline. Se adicionar ou remover arquivos, atualize `ASSETS` e a versão de `CACHE` em `sw.js`.
