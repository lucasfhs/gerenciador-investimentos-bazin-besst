/** Utilitários de datas de calendário (00:00 UTC representando um dia em São Paulo). */

export const SP_TZ = "America/Sao_Paulo";

/** Cria a data de calendário (00:00 UTC) para ano/mês(1-12)/dia. */
export function calDate(year: number, month: number, day: number): Date {
  return new Date(Date.UTC(year, month - 1, day));
}

/** "dd/mm/aaaa" -> data de calendário. Retorna null se inválida. */
export function parseBrDate(s: string | null | undefined): Date | null {
  if (!s) return null;
  const m = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(s.trim());
  if (!m) return null;
  const [, d, mo, y] = m;
  const year = Number(y);
  if (year < 1900 || year > 2200) return null; // B3 usa 31/12/9999 como "sem data"
  const date = calDate(year, Number(mo), Number(d));
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Data de hoje em São Paulo, como data de calendário. */
export function todaySP(now: Date = new Date()): Date {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: SP_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const get = (t: string) => Number(parts.find((p) => p.type === t)!.value);
  return calDate(get("year"), get("month"), get("day"));
}

/** Soma anos a uma data de calendário (29/02 vira 28/02 quando necessário). */
export function addYears(date: Date, years: number): Date {
  const y = date.getUTCFullYear() + years;
  const m = date.getUTCMonth();
  const d = Math.min(date.getUTCDate(), daysInMonth(y, m));
  return new Date(Date.UTC(y, m, d));
}

function daysInMonth(year: number, month0: number): number {
  return new Date(Date.UTC(year, month0 + 1, 0)).getUTCDate();
}
