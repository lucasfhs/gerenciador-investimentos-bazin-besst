/** Formatação pt-BR. Datas de calendário (00:00 UTC) usam UTC; instantes (fetchedAt) usam America/Sao_Paulo. */

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const pct = new Intl.NumberFormat("pt-BR", { style: "percent", minimumFractionDigits: 1, maximumFractionDigits: 1 });
const pctSigned = new Intl.NumberFormat("pt-BR", { style: "percent", minimumFractionDigits: 1, maximumFractionDigits: 1, signDisplay: "exceptZero" });
const dateCal = new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC", day: "2-digit", month: "2-digit", year: "numeric" });
const dateTime = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export const DASH = "—";

type N = number | null | undefined;
const ok = (v: N): v is number => v !== null && v !== undefined && Number.isFinite(v);

export function fmtBRL(v: N, digits = 2): string {
  if (!ok(v)) return DASH;
  if (digits === 2) return brl.format(v);
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: digits, maximumFractionDigits: digits }).format(v);
}

export function fmtPct(v: N, signed = false): string {
  if (!ok(v)) return DASH;
  return (signed ? pctSigned : pct).format(v);
}

/** Volume financeiro compacto: R$ 1,2 mi / R$ 350 mil. */
export function fmtVolume(v: N): string {
  if (!ok(v)) return DASH;
  if (v >= 1e9) return `R$ ${(v / 1e9).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} bi`;
  if (v >= 1e6) return `R$ ${(v / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mi`;
  if (v >= 1e3) return `R$ ${(v / 1e3).toLocaleString("pt-BR", { maximumFractionDigits: 0 })} mil`;
  return brl.format(v);
}

/** Data de calendário (pregão, data-com): dd/mm/aaaa. */
export function fmtDate(d: Date | string | null | undefined): string {
  if (!d) return DASH;
  const x = typeof d === "string" ? new Date(d) : d;
  return Number.isNaN(x.getTime()) ? DASH : dateCal.format(x);
}

/** Instante (ex.: quando o dado foi baixado): dd/mm/aaaa hh:mm no horário de São Paulo. */
export function fmtDateTime(d: Date | string | null | undefined): string {
  if (!d) return DASH;
  const x = typeof d === "string" ? new Date(d) : d;
  return Number.isNaN(x.getTime()) ? DASH : dateTime.format(x).replace(",", "");
}

/** Múltiplo: 6,8x. */
export function fmtMultiple(v: N, digits = 1): string {
  if (!ok(v)) return DASH;
  return `${v.toLocaleString("pt-BR", { minimumFractionDigits: digits, maximumFractionDigits: digits })}x`;
}

/** Número genérico pt-BR. */
export function fmtNum(v: N, digits = 0): string {
  if (!ok(v)) return DASH;
  return v.toLocaleString("pt-BR", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

/** Quantidade de ações: inteiros sem casas, frações com até 4. */
export function fmtQty(v: N): string {
  if (!ok(v)) return DASH;
  return v.toLocaleString("pt-BR", { maximumFractionDigits: 4 });
}

const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
/** "aaaa-mm" -> "mar/26". */
export function fmtMonth(ym: string): string {
  const [y, m] = ym.split("-");
  return `${MONTHS[Number(m) - 1]}/${y.slice(2)}`;
}
