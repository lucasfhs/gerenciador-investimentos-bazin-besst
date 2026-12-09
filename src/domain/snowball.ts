/**
 * Simulador "bola de neve". Função pura, passo mensal.
 * Premissas (explícitas na tela):
 *  - o DY (sobre o valor de mercado) fica constante: as cotações sobem no mesmo ritmo dos dividendos;
 *  - o crescimento anual dos dividendos é aplicado mês a mês ((1+g)^(1/12));
 *  - renda distribuída todo mês (DY/12), líquida de IR pela alíquota informada;
 *  - reinvestindo, a renda líquida vira aporte no mesmo mês; sem reinvestir, fica de fora do patrimônio.
 */

export interface SnowballInput {
  initial: number;
  monthly: number;
  years: number;
  dy: number; // anual, ex. 0.07
  dividendGrowth: number; // anual, ex. 0.04
  reinvest: boolean;
  taxRate?: number; // 0..1
  /** Corrige o aporte mensal pelo mesmo crescimento a cada 12 meses. */
  growContribution?: boolean;
  /** Meta de renda mensal líquida. */
  goalMonthlyIncome?: number | null;
}

export interface SnowballYear {
  year: number; // 1..N
  wealth: number; // patrimônio ao fim do ano
  contributed: number; // total aportado do bolso até o fim do ano (inclui inicial)
  monthlyIncome: number; // renda mensal líquida no último mês do ano
  incomeYear: number; // renda líquida recebida no ano
  incomeWithdrawn: number; // renda não reinvestida acumulada
}

export interface SnowballResult {
  years: SnowballYear[];
  /** Mês (1 = primeiro) em que a renda mensal líquida atinge a meta; null se não atinge. */
  goalMonth: number | null;
}

export function simulateSnowball(i: SnowballInput): SnowballResult {
  const monthlyGrowth = Math.pow(1 + i.dividendGrowth, 1 / 12) - 1;
  const tax = i.taxRate ?? 0;
  let wealth = Math.max(0, i.initial);
  let contributed = wealth;
  let contribution = Math.max(0, i.monthly);
  let withdrawn = 0;
  let goalMonth: number | null = null;
  const years: SnowballYear[] = [];
  let incomeYear = 0;
  let lastIncome = 0;
  for (let m = 1; m <= Math.round(i.years * 12); m++) {
    wealth *= 1 + monthlyGrowth; // valorização acompanha os dividendos (DY constante)
    const income = ((wealth * i.dy) / 12) * (1 - tax);
    lastIncome = income;
    incomeYear += income;
    if (goalMonth === null && i.goalMonthlyIncome && income >= i.goalMonthlyIncome) goalMonth = m;
    if (i.reinvest) wealth += income;
    else withdrawn += income;
    wealth += contribution;
    contributed += contribution;
    if (m % 12 === 0) {
      years.push({ year: m / 12, wealth, contributed, monthlyIncome: lastIncome, incomeYear, incomeWithdrawn: withdrawn });
      incomeYear = 0;
      if (i.growContribution) contribution *= 1 + i.dividendGrowth;
    }
  }
  return { years, goalMonth };
}
