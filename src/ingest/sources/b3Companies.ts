/**
 * Cadastro e proventos das companhias listadas (B3, "listedCompaniesProxy").
 * Endpoint público usado pelo site da B3, sem documentação oficial: tudo é validado com Zod
 * e qualquer mudança de formato vira erro explícito na ingestão.
 */
import { z } from "zod";
import { fetchJson } from "../http";

export const B3_PROVENTOS_SOURCE = "B3 proventos";
export const B3_CADASTRO_SOURCE = "B3 cadastro";
const BASE = "https://sistemaswebb3-listados.b3.com.br/listedCompaniesProxy/CompanyCall";

function url(method: string, payload: object) {
  return `${BASE}/${method}/${Buffer.from(JSON.stringify(payload)).toString("base64")}`;
}

const SupplementCash = z.object({
  isinCode: z.string(),
  label: z.string(),
  rate: z.string(),
  approvedOn: z.string().nullish(),
  lastDatePrior: z.string(),
  paymentDate: z.string().nullish(),
  relatedTo: z.string().nullish(),
});
const SupplementStock = z.object({
  isinCode: z.string(),
  label: z.string(),
  factor: z.string(),
  lastDatePrior: z.string(),
});
const Supplement = z.object({
  code: z.string(),
  codeCVM: z.string().nullish(),
  tradingName: z.string(),
  numberCommonShares: z.string().nullish(),
  numberPreferredShares: z.string().nullish(),
  cashDividends: z.array(SupplementCash).nullish(),
  stockDividends: z.array(SupplementStock).nullish(),
});
export type B3Supplement = z.infer<typeof Supplement>;

/** Dados complementares: código CVM, nome de pregão, proventos recentes (com data de pagamento) e desdobramentos. */
export async function fetchSupplement(issuer: string): Promise<B3Supplement | null> {
  const data = await fetchJson<unknown[]>(url("GetListedSupplementCompany", { issuingCompany: issuer, language: "pt-br" }));
  if (!Array.isArray(data) || data.length === 0) return null;
  return Supplement.parse(data[0]);
}

const Detail = z.object({
  issuingCompany: z.string(),
  companyName: z.string(),
  tradingName: z.string(),
  cnpj: z.string().nullish(),
  industryClassification: z.string().nullish(),
  otherCodes: z.array(z.object({ code: z.string(), isin: z.string() })).nullish(),
});
export type B3Detail = z.infer<typeof Detail>;

/** Detalhe da companhia: razão social, CNPJ, classificação setorial e tickers/ISIN. */
export async function fetchDetail(codeCvm: string): Promise<B3Detail | null> {
  const data = await fetchJson<unknown>(url("GetDetail", { codeCVM: codeCvm, language: "pt-br" }));
  if (!data || typeof data !== "object") return null;
  return Detail.parse(data);
}

const CashHistoryItem = z.object({
  typeStock: z.string(),
  dateApproval: z.string().nullish(),
  valueCash: z.string(),
  corporateAction: z.string(),
  lastDatePriorEx: z.string(),
  /** Quantidade de ações a que o valor se refere (às vezes 1000 em dados antigos). */
  quotedPerShares: z.string().nullish(),
});
const CashHistoryPage = z.object({
  page: z.object({ totalPages: z.number().nullish() }),
  results: z.array(CashHistoryItem),
});
export type B3CashHistoryItem = z.infer<typeof CashHistoryItem>;

/**
 * O endpoint de histórico filtra por nome de pregão (busca aproximada) e não aceita "/":
 * "KLABIN S/A" precisa ir como "KLABIN SA".
 */
export function historyTradingName(tradingName: string): string {
  return tradingName.replace(/\//g, "").replace(/\s+/g, " ").trim();
}

/** Histórico completo de proventos em dinheiro (todas as páginas). */
export async function fetchCashHistory(issuer: string, tradingName: string): Promise<B3CashHistoryItem[]> {
  const out: B3CashHistoryItem[] = [];
  const name = historyTradingName(tradingName);
  for (let page = 1; page <= 50; page++) {
    const raw = await fetchJson<unknown>(
      url("GetListedCashDividends", { language: "pt-br", pageNumber: page, pageSize: 120, tradingName: name, issuingCompany: issuer }),
    );
    const parsed = CashHistoryPage.parse(raw);
    out.push(...parsed.results);
    if (!parsed.page.totalPages || page >= parsed.page.totalPages) break;
  }
  return out;
}
