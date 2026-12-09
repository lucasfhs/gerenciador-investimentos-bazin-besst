# Gerenciador de Investimentos · Bazin & BESST

App web pessoal para investir em ações perenes da B3 com foco em dividendos (filosofia de Luiz Barsi) e preço-teto de Décio Bazin.

> Uso pessoal. **Não é recomendação de investimento.**

## Demonstração

### Visão geral e tema escuro
A carteira perene contra o preço-teto, ideias fora da carteira com maior score, próximos proventos e a troca de tema (claro, escuro ou sistema).

![Visão geral e tema escuro](docs/gifs/01-visao-geral.gif)

### Oportunidades
Todas as ações da B3 com proventos: busca, filtros (só BESST, abaixo do teto), o detalhamento do score ao passar o mouse, ordenação por coluna e escolha das colunas visíveis.

![Tela de oportunidades](docs/gifs/02-oportunidades.gif)

### Página da ação
Cotação, preço-teto e margem, avisos (como corte de proventos), score explicado componente a componente, fundamentos da CVM, proventos por ano, demonstrações e histórico de proventos com marcação de extraordinários.

![Página da ação](docs/gifs/03-acao.gif)

### Carteira perene
Alocação-alvo por setor, peso-alvo por ação (igual ou manual), sinal em relação ao teto, tese de cada ação e o menu de ações de cada linha (mudar de setor, mover para o radar, remover).

![Carteira perene](docs/gifs/04-carteira.gif)

### Aporte do mês e simulador bola de neve
O aporte sugere quantas ações comprar de cada uma, só entre as abaixo do teto, para aproximar a carteira dos pesos-alvo. O simulador projeta patrimônio e renda mensal e mostra o ano em que a meta é atingida.

![Aporte e simulador](docs/gifs/05-aporte-simulador.gif)

### Calendário de proventos
Datas-com e pagamentos da carteira e do radar, mês a mês, com filtros por lista e por tipo de data.

![Calendário de proventos](docs/gifs/06-calendario.gif)

### Configurações
Perfis de estratégia (yield mínimo, anos da média, extraordinários), setores perenes BESST, yield mínimo por setor e pesos do score.

![Configurações](docs/gifs/07-configuracoes.gif)

## Status das fases

| Fase | Conteúdo | Status |
|---|---|---|
| 1. Fundação | Banco, ingestão (cotações, proventos, desdobramentos, setores), tela Oportunidades, testes das fórmulas | ✅ |
| 2. Carteira perene | Seed da carteira/radar, pesos por setor e ação, configurações e perfis, página por ação | ✅ |
| 3. Fundamentos e score | CVM (DFP/ITR), P/L, P/VP, ROE, payout, dívida, CAGR, consistência, score explicável, filtros avançados | ✅ |
| 4. Investimentos e aporte | Operações, importação CSV, preço médio, proventos recebidos, renda mensal, IR configurável, sugestão de aporte | ✅ |
| 5. Simulador, calendário e alertas | Bola de neve, calendário de data-com/pagamento, alertas de cruzamento do teto | ✅ |
| 6. Redesign visual | Interface shadcn/ui no estilo Vercel: cabeçalho com abas, faixa de título, cartões, tabelas e controles shadcn, letras maiores, tema escuro, escolha de colunas | ✅ |

## Requisitos

- Node.js 22+ e npm
- Nenhum token: todas as fontes da fase 1 são públicas e gratuitas.

## Como subir

```bash
npm install                 # também gera o client do Prisma
cp .env.example .env        # se ainda não existir
npm run setup               # cria o banco SQLite (data/carteira.db), os perfis, a carteira perene e o radar
npm run ingest -- full      # primeira carga: ~1–5 min
npm run dev                 # http://localhost:3000
```

Testes: `npm test`. Checagem de tipos: `npm run typecheck`.

## Ingestão de dados

| Comando | O que faz | Quando |
|---|---|---|
| `npm run ingest` (= `daily`) | Cotações dos últimos dias úteis (COTAHIST) e recálculo dos indicadores | Todo dia útil, após ~20h |
| `npm run ingest -- weekly` | O de cima + cadastro, setor, nº de ações, proventos e desdobramentos de todos os emissores + demonstrações da CVM | 1× por semana |
| `npm run ingest -- financials` | Só as demonstrações da CVM (DFP/ITR) e o recálculo | Depois da temporada de balanços |
| `npm run ingest -- snapshots` | Só o recálculo dos indicadores e dos alertas | Raramente (a interface recalcula sozinha ao mudar perfis) |
| `npm run ingest -- full` | Tudo, inclusive o fechamento de fim de ano dos últimos 10 anos (DY médio) | Primeira carga, ou para reconstruir |
| `npm run ingest -- issuer TAEE ITSA` | Só os emissores informados (código de 4 letras) | Correções pontuais |

Cada etapa grava um registro em `IngestRun` (contagens e falhas). A interface só lê o banco local e nunca chama fontes externas.

Os ZIPs da CVM (cerca de 13 MB por ano de DFP e 30 MB de ITR) ficam em cache em `.cache/cvm` e são revalidados a cada 6 dias (anos recentes) ou 30 dias (anos antigos). A ingestão diária gera os **alertas**: quando uma ação da carteira ou do radar passa de "perto/acima" para "abaixo do teto" no perfil ativo.

### Agendamento (Fedora/Linux, systemd de usuário)

`~/.config/systemd/user/carteira-ingest.service`:

```ini
[Unit]
Description=Gerenciador de Investimentos - ingestão

[Service]
Type=oneshot
WorkingDirectory=/home/SEU_USUARIO/Documentos/investidor
ExecStart=/usr/bin/npm run ingest -- daily
```

`~/.config/systemd/user/carteira-ingest.timer`:

```ini
[Unit]
Description=Ingestão diária do Gerenciador de Investimentos

[Timer]
OnCalendar=Mon..Fri 20:30 America/Sao_Paulo
Persistent=true

[Install]
WantedBy=timers.target
```

Para a carga semanal, crie um par `carteira-ingest-weekly.{service,timer}` com `ingest -- weekly` e `OnCalendar=Sat 10:00 America/Sao_Paulo`. Ative com:

```bash
systemctl --user daemon-reload
systemctl --user enable --now carteira-ingest.timer carteira-ingest-weekly.timer
```

Alternativa com `crontab -e` (horário do sistema):

```cron
30 20 * * 1-5 cd ~/Documentos/investidor && npm run ingest -- daily  >> data/ingest.log 2>&1
0 10 * * 6    cd ~/Documentos/investidor && npm run ingest -- weekly >> data/ingest.log 2>&1
```

## Telas

- **Início**: painel com patrimônio, renda passiva, carteira contra o preço-teto (barra de margem), ideias fora da carteira (abaixo do teto, liquidez ≥ R$ 1 mi/dia, maior score), próximos proventos e alertas não lidos.
- **Oportunidades**: todas as ações da B3 com DY, preço-teto, margem, sinal, score, P/L, ROE, payout, dívida, anos pagando e liquidez. Filtros (busca, setor, DY mínimo, só BESST, abaixo do teto, fora da carteira) e avançados (anos mínimos pagando, dívida máxima, score mínimo, liquidez). Botão **Colunas** escolhe o que aparece (fica salvo no navegador). Faixa verde = abaixo do teto e fora da carteira.
- **Carteira perene**: ações por setor, peso-alvo por setor e por ação, peso atual (das suas operações), gráfico alvo × atual e o radar.
- **Página da ação** (`/acao/TICKER`): indicadores, score com a conta de cada componente, fundamentos, proventos por ano (gráfico), demonstrações da CVM, tese e histórico de proventos com a decisão manual de "extraordinário".
- **Calendário**: data-com e pagamento da carteira e do radar (dos últimos 30 dias em diante), com o valor bruto que a sua posição recebe.
- **Meus investimentos**: registro de compra/venda ou importação CSV, posições (preço médio, resultado, peso, proventos recebidos, yield on cost), renda mensal recebida e projetada (declarada + estimada) e a lista de proventos da posição.
- **Aporte do mês**: digite o valor e veja quantas ações comprar de cada uma; opção de somar os proventos recebidos no mês.
- **Simulador**: bola de neve com aporte mensal, horizonte, DY, crescimento dos dividendos, IR, reinvestimento e meta de renda; gráficos de patrimônio e de renda e a tabela ano a ano.
- **Alertas**: cruzamentos do teto para baixo; o número de não lidos aparece no menu.
- **Configurações**: perfis de estratégia (yield global e por setor, N anos, extraordinários, limiar, setores perenes, **pesos do score**), **alíquotas de IR** e correção manual de setor.

A navegação fica nas abas do topo. O tema segue o sistema; o menu do ícone de sol/lua no canto superior direito escolhe claro, escuro ou sistema e guarda a escolha.

### Importação CSV de operações

```csv
data;ticker;operacao;quantidade;preco;taxas;nota
15/03/2024;TAEE11;compra;100;35,20;4,90;corretora X
02/04/2024;BBSE3;venda;50;33,10;0;
```

Cabeçalho obrigatório com `data`, `ticker`, `quantidade` e `preco` (ordem livre; aceita também `ativo`, `qtd`, `preço unitário`...). `operacao` (compra/venda ou C/V), `taxas` e `nota` são opcionais. Separador `;` ou `,`; números `1.234,56` ou `1234.56`; datas `dd/mm/aaaa` ou `aaaa-mm-dd`; ticker fracionário (`TAEE11F`) vira o papel normal. A tela mostra a prévia linha a linha com os erros, e a importação é tudo ou nada (inclusive se alguma venda deixar a posição negativa).

O seed só cria o que não existe: rodar `npm run db:seed` de novo não apaga suas edições. Exceção: a correção de setor da Itaúsa (Bancos) é reaplicada se estiver vazia.

## Fontes de dados

| Dado | Fonte | Observações |
|---|---|---|
| Universo de ações, cotações, volume | B3 COTAHIST (arquivos diários, oficiais) | Só ações e units do lote padrão (BDI 02). Arquivos antigos ficam em cache em `.cache/` |
| Proventos (dividendo, JCP, data-com, pagamento), desdobramentos, grupamentos, bonificações | B3 `listedCompaniesProxy` (endpoint público do site da B3, não documentado) | Validado com Zod; o histórico é conferido contra os proventos recentes do emissor |
| Setor | Classificação setorial da B3 | Correção manual (`Company.sectorManual`) ganha da B3 |
| Número de ações | Cadastro do emissor na B3 (ON e PN) | Base do valor de mercado e do payout |
| Demonstrações financeiras | CVM Dados Abertos: DFP (anual) e ITR (trimestral) | Oficial, sem cadastro. Contas localizadas pela descrição, consolidado quando existe |
| Fallback de proventos | Yahoo Finance (`TICKER.SA`) | Só quando a B3 falha para o emissor. Não distingue dividendo de JCP e estima a data-com |
| Opcional | brapi.dev (`BRAPI_TOKEN`) | Não usada por padrão: o plano gratuito tem 1 ticker por chamada e 3 meses de histórico |

## Como os números são calculados

- **Valores de proventos**: brutos (JCP antes do IR), por ação, ajustados por desdobramento, grupamento e bonificação. Restituição de capital é guardada, mas não entra em DY nem no teto.
- **Data de referência**: o último pregão com dados.
- **Provento médio de N anos**: soma dos proventos com data-com em (ref − N anos, ref] ÷ N. Se o histórico for menor que N anos, divide por N mesmo assim (conservador) e mostra aviso.
- **Preço-teto (Bazin)**: provento médio ÷ yield mínimo (do setor, se configurado; senão o global).
- **Margem**: preço-teto ÷ cotação − 1. **Sinal**: abaixo do teto; perto (até 5% acima, configurável); acima.
- **DY 12m**: proventos com data-com nos últimos 12 meses ÷ cotação (inclui extraordinários).
- **DY médio de N anos**: média, nos N anos-calendário completos, de (proventos do ano ÷ fechamento do último pregão do ano).
- **Proventos extraordinários**: uma distribuição (mesma data-com) é marcada quando, sozinha, supera 1,5× o total anual típico dos anos vizinhos (mediana de até 3 anos para cada lado). Excluídos do teto por padrão; dá para corrigir manualmente (`Dividend.extraordinaryManual`).
- **Dados faltantes** aparecem como "—" com aviso, nunca como zero. Passe o mouse sobre qualquer número para ver a fonte e a data.

### Fundamentos (fase 3)

- **Lucro, EBIT, PL**: DRE e balanço consolidados da CVM (individual se a empresa não publica consolidado). Lucro e PL são os atribuídos aos controladores; se a empresa preenche essa linha com zero, usa o total.
- **12 meses (TTM)**: último exercício + acumulado do ano no último ITR − acumulado do mesmo período do ano anterior. Saldos (PL, dívida, caixa) são os do último ITR.
- **Valor de mercado**: Σ ações de cada classe × cotação da classe (papel mais líquido). **P/L** e **P/VP** usam esse valor.
- **ROE** = lucro 12m ÷ PL. **Payout** = proventos 12m × nº de ações ÷ lucro 12m.
- **Dívida líquida/EBITDA** = (empréstimos e financiamentos + debêntures − caixa e aplicações) ÷ (EBIT + depreciação e amortização do fluxo de caixa). Bancos e seguradoras: "n/a" (a dívida é parte da operação).
- **CAGR do lucro 5 anos**: entre o último exercício e o de 5 anos antes (só com os dois positivos).
- **Consistência**: anos com provento entre os 10 anos-calendário completos; corte = queda > 25% no total anual nos últimos 5 anos (extraordinários seguem a regra do perfil); regularidade pela mediana de pagamentos por ano.
- **Score 0–100**: média ponderada de notas 0–100 por componente (DY médio, consistência, payout, ROE, endividamento, margem até o teto). As regras de cada nota aparecem na página da ação; os pesos ficam no perfil. Componente sem dado sai da conta e o peso é redistribuído; com menos da metade do peso disponível o score fica "—".

### Investimentos (fase 4)

- **Preço médio**: compras somam quantidade × preço + taxas; vendas baixam pelo preço médio (não o alteram) e geram resultado realizado. Tudo convertido para a base de ações atual.
- **Proventos recebidos**: para cada provento, a posição ao fim da data-com (compra na data-com dá direito) × valor. Data de pagamento ausente na fonte: usa a data-com.
- **IR**: alíquota por tipo (dividendo, JCP, rendimento, outro) definida por você em Configurações. O app não embute regra tributária; sem configuração, os valores são brutos.
- **Projeção 12 meses**: proventos declarados ainda não pagos + estimativa (o mesmo mês do ano anterior, sem extraordinários, com a posição atual) quando nada foi declarado para aquele papel no mês.
- **Yield on cost** = proventos por ação dos últimos 12 meses ÷ preço médio.
- **Sugestão de aporte**: só ações da carteira **abaixo do teto** e com peso-alvo. Compra uma ação por vez na de maior prioridade (déficit relativo de peso × (1 + margem)), desde que a compra aproxime a posição do alvo calculado com o patrimônio após o aporte. O que não fecha uma ação vira sobra.

### Simulador (fase 5)

Passo mensal. O DY sobre o valor de mercado fica constante (as cotações acompanham o crescimento dos dividendos), a renda é mensal (DY ÷ 12) e líquida de IR. Reinvestindo, a renda vira aporte no mesmo mês. Valores nominais.

Os testes cobrem todas as fórmulas (`npm test`). `tests/real-taee11.test.ts` confere TAEE11 com números reais calculados à mão, e `tests/cvm.test.ts` confere Taesa e Banco do Brasil contra a DFP 2025.

## Limitações conhecidas

- A B3 informa a data de pagamento só para proventos recentes (cerca de 1 ano); os antigos ficam sem ela.
- Ações que trocaram de código só têm preços de fim de ano antigos se o ISIN foi mantido.
- Proventos de classes que deixaram de negociar (ex.: CPLE6 após a unificação da Copel) não são atribuídos ao papel atual.
- Papéis muito ilíquidos podem trazer dados estranhos da fonte (ex.: HBTS5). Use o filtro de liquidez.
- O plano de contas da CVM varia entre empresas: holdings, bancos e seguradoras podem ter linhas que o mapeamento não encontra (o campo fica "—"). EBITDA usa a depreciação do fluxo de caixa, sem ajustes recorrentes.
- O número de ações vem do cadastro da B3 e inclui ações em tesouraria.
- Alertas por e-mail ainda não existem: os alertas ficam gravados no banco, prontos para um notificador.
