# Previews do Gerenciador de Investimentos

GIFs feitos com **capturas reais do projeto executado localmente**: build de produção do
Next.js servido por `next start`, lendo uma **cópia temporária** do banco SQLite com os
dados públicos já ingeridos (B3, CVM, Yahoo). Não há respostas simuladas nem dados de
exemplo embutidos na interface. A compra de TAEE11 mostrada em "Meus investimentos" foi
gravada de verdade, mas só na cópia, que é apagada ao final. A captura confere que o
banco real (`data/carteira.db`) não muda. Moldura, legendas, cursor destacado e
transições são elementos editoriais.

| Arquivo | Conteúdo | Duração | Tamanho |
| --- | --- | --- | --- |
| [gerenciador-demo.gif](./gerenciador-demo.gif) | Visão geral das nove etapas | 60 s | 5,99 MiB |
| [gerenciador-analise.gif](./gerenciador-analise.gif) | Oportunidades e página da ação | 28 s | 1,16 MiB |
| [gerenciador-carteira.gif](./gerenciador-carteira.gif) | Carteira perene, registro de compra e aporte do mês | 34 s | 1,89 MiB |
| [gerenciador-planejamento.gif](./gerenciador-planejamento.gif) | Simulador, calendário de proventos e configurações | 29 s | 1,66 MiB |

Todos têm resolução de **1280 × 1000**, **25 fps constantes (40 ms por quadro)**,
legendas em português e reprodução em loop.

Os 25 fps se referem à **montagem editorial das capturas**: cursor, transições, pulso dos
cliques e barras de progresso são desenhados quadro a quadro. A montagem não inventa
estados intermediários da interface que não foram capturados.

## O que a demonstração comprova

1. A visão geral mostra a carteira perene contra o preço-teto, e o tema escuro é aplicado.
2. Oportunidades lista as ações da B3; os filtros "Só BESST" e "Abaixo do teto", o detalhamento
   do score, a ordenação e o menu de colunas funcionam.
3. A busca leva à TAEE11, com preço-teto, score explicado, fundamentos e proventos.
4. A carteira perene mostra pesos por setor e por ação; o menu de cada linha abre o submenu de setor.
5. Uma compra de 100 TAEE11 a R$ 38,60 é gravada; a posição e o preço médio são recalculados.
6. O aporte de R$ 5.000 sugere compras só entre as ações abaixo do teto, já considerando a posição.
7. O simulador, com R$ 2.500 por mês por 25 anos, mostra o ano em que a meta de renda é atingida.
8. O calendário filtra datas-com e pagamentos.
9. Os pesos do score mudam nos controles deslizantes (sem salvar).

Cada passo é verificado durante a captura (`.capture/validation.json`), junto com a lista de
erros do navegador, que precisa estar vazia.

## Como gerar de novo

Pré-requisitos: Node 22, Python 3.10+ com Pillow, FFmpeg 6+, fontes Noto Sans e o banco
local já populado (`npm run setup` e `npm run ingest -- full` na raiz).

```bash
npm ci --prefix preview/tools
# usa o Chrome do sistema; sem CHROME_PATH, rode antes `npx playwright install chromium`
CHROME_PATH=/usr/bin/google-chrome npm run capture --prefix preview/tools
python3 preview/tools/render.py
```

`capture.mjs` faz o build de produção (pule com `SKIP_BUILD=1`), sobe o app numa porta livre
em `127.0.0.1` com a cópia do banco, navega com Playwright (1200 × 720) e grava
`.capture/scenes.json`. `render.py` monta os GIFs e só substitui os arquivos se cada um tiver
loop infinito, 1280 × 1000, todos os quadros com 40 ms e menos de 10 MiB
(`.capture/render-validation.json`).
