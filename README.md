# placar

Placar simples para celular, com dois times, que funciona com a tela em pé ou deitada.

**Acesse:** https://patrickvsilva.github.io/placar/

## Como usar

- **Tocar** ou **arrastar para cima** na metade de um time soma 1 ponto.
- **Arrastar para baixo** tira 1 ponto.
- **Segurar** vai tirando pontos, cada vez mais rápido, até você soltar ou o placar chegar a 0.

Os botões no centro da tela:

- **Configurar**: escolhe o tipo de placar (simples ou beach tennis) e edita o nome e a cor de cada time.
- **Zerar**: zera o placar.
- **Trocar**: troca os times de lado.

### Beach tennis

Conta pontos (15, 30, 40), games e sets sozinho:

- Game sem vantagem: em 40-40, o próximo ponto decide.
- Set até 6 games com 2 de diferença; em 6-6, tie-break até 7 com 2 de diferença.
- A bolinha ao lado do nome mostra quem saca, inclusive nos tie-breaks. Em **Configurar**, escolha quem começa sacando.
- Formatos:
  - **1 set**.
  - **3 sets**: vence quem ganhar 2.
  - **4 sets**: vence quem ganhar 3.
- Em 1 a 1 (3 sets) ou 2 a 2 (4 sets), o app pergunta se o desempate é em **super tie-break** até 10 (2 de diferença) ou em **set normal**.

A página [regras.html](regras.html), com link em **Configurar**, explica a contagem.

Nesse modo, **arrastar para baixo** desfaz o último ponto do jogo, em qualquer um dos lados, mesmo que ele tenha fechado um game ou set; **segurar** vai desfazendo. Cada tipo de placar guarda sua própria pontuação.

O placar e a configuração ficam salvos no aparelho. Enquanto o placar está aberto, a tela não apaga. Para instalar, use "Adicionar à tela inicial" no navegador; depois disso funciona também sem internet.

## Desenvolvimento

É HTML/CSS/JS puro, sem build. Para rodar localmente:

```bash
python -m http.server 8000
```

Publicação: GitHub Pages, a partir da branch `main` (raiz). O service worker busca sempre da rede e só usa o cache quando está offline. Se adicionar ou remover arquivos, atualize `ASSETS` e a versão de `CACHE` em `sw.js`.
