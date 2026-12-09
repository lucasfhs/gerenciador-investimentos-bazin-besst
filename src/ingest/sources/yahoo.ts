/**
 * Fallback: Yahoo Finance (tickers ".SA"). Usado só quando a B3 falha para um emissor.
 * Limitações: não distingue dividendo de JCP, informa data-ex (não data-com) e valores já ajustados por desdobramento.
 */
import { z } from "zod";
import { fetchJson } from "../http";

export const YAHOO_SOURCE = "Yahoo Finance";

const Chart = z.object({
  chart: z.object({
    result: z
      .array(
        z.object({
          events: z
            .object({ dividends: z.record(z.string(), z.object({ amount: z.number(), date: z.number() })).optional() })
            .optional(),
        }),
      )
      .nullable(),
  }),
});

/** Proventos dos últimos `years` anos: data-ex (data de calendário) e valor ajustado. */
export async function fetchYahooDividends(ticker: string, years = 10): Promise<{ exDate: Date; amount: number }[]> {
  const raw = await fetchJson<unknown>(
    `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}.SA?range=${years}y&interval=1mo&events=div`,
    { retries: 2 },
  );
  const parsed = Chart.parse(raw);
  const divs = parsed.chart.result?.[0]?.events?.dividends ?? {};
  return Object.values(divs).map((d) => {
    // Yahoo devolve o horário de abertura do pregão; convertendo para a data em São Paulo (UTC−3).
    const sp = new Date(d.date * 1000 - 3 * 3_600_000);
    return { exDate: new Date(Date.UTC(sp.getUTCFullYear(), sp.getUTCMonth(), sp.getUTCDate())), amount: d.amount };
  });
}
