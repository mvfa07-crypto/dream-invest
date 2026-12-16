# Dream Invest

Painel pessoal para acompanhar caixinhas de investimento a 100% do CDI e controlar gastos mensais.

## Funcionalidades

- **Investimentos:** caixinhas por objetivo (reserva, sonhos, projetos), aportes com data, rendimento bruto e líquido com IR regressivo e IOF, metas e progresso.
- **Projeções:** gráfico de projeção e alocação por caixinha, com períodos de 6 meses a 5 anos.
- **Simulador de juros:** compara o rendimento a 100% do CDI com a poupança, com extrato projetado mês a mês.
- **Gastos mensais:** lançamentos fixos e variáveis por categoria, total do mês, média diária, projeção e comparação com o mês anterior.
- **Bancos (Open Finance):** saldos, faturas, investimentos e transações do Inter e do Nubank via Pluggy, com importação dos gastos do mês. Veja [OPEN-FINANCE.md](OPEN-FINANCE.md).
- **Exportação e backup:** exporta os aportes em CSV e salva ou restaura um backup completo em JSON.

## Como usar

O painel é um único arquivo, `index.html`, feito para rodar como artefato no claude.ai. Lá, os dados ficam salvos no banco privado da conta de quem abre a página, e só essa pessoa vê os próprios dados.

Também está publicado no GitHub Pages: **https://mvfa07-crypto.github.io/dream-invest/**. Fora do claude.ai, os dados ficam salvos apenas no navegador usado (localStorage). Use **Dados e backup** para salvar um arquivo e levar os dados para outro aparelho.

## Premissas

- Taxa CDI inicial de 13,65% a.a., editável no próprio painel (botão CDI no topo) e salva na conta.
- Poupança estimada em 6,17% a.a.
- Valores são estimativas e não substituem o extrato da instituição financeira.

## Tecnologias

HTML, CSS e JavaScript puros (mais um Cloudflare Worker opcional em `openfinance-worker/` para o Open Finance), com [Chart.js](https://www.chartjs.org/) 4.4.1, [Font Awesome](https://fontawesome.com/) 6.5.1 e a fonte Inter.
