/** Parsers puros dos formatos da B3 (testáveis sem rede). */
import { calDate } from "@/domain/dates";
import type { DividendType } from "@/domain/types";

/** "1.033.496,72" -> 1033496.72 ; "" -> null */
export function parseBrNumber(s: string | null | undefined): number | null {
  if (s === null || s === undefined) return null;
  const t = String(s).trim();
  if (!t) return null;
  const n = Number(t.replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

export function mapB3DividendLabel(label: string): DividendType {
  const l = label.trim().toUpperCase();
  if (l.startsWith("DIVIDENDO")) return "DIVIDENDO";
  if (l.startsWith("JRS CAP PROPRIO") || l.startsWith("JUROS")) return "JCP";
  if (l.startsWith("RENDIMENTO")) return "RENDIMENTO";
  if (l.startsWith("REST CAP") || l.startsWith("RESTITUI")) return "RESTITUICAO";
  return "OUTRO";
}

export interface CotahistRow {
  date: Date;
  ticker: string;
  shortName: string;
  especi: string; // ON, PN, PNB, UNT... (sem marcadores ex-direito)
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  trades: number;
  isin: string;
}

/**
 * Lê um arquivo COTAHIST (layout "SeriesHistoricas", 245 colunas) e devolve só ações/units
 * do lote padrão do mercado à vista (CODBDI 02, TPMERC 010).
 */
export function parseCotahist(text: string): CotahistRow[] {
  const rows: CotahistRow[] = [];
  for (const raw of text.split(/\r?\n/)) {
    if (raw.length < 245 || !raw.startsWith("01")) continue;
    const codbdi = raw.slice(10, 12);
    const tpmerc = raw.slice(24, 27);
    if (codbdi !== "02" || tpmerc !== "010") continue;
    const fatcot = Number(raw.slice(210, 217)) || 1;
    const price = (a: number, b: number) => Number(raw.slice(a, b)) / 100 / fatcot;
    rows.push({
      date: calDate(Number(raw.slice(2, 6)), Number(raw.slice(6, 8)), Number(raw.slice(8, 10))),
      ticker: raw.slice(12, 24).trim(),
      shortName: raw.slice(27, 39).trim(),
      especi: raw.slice(39, 49).trim().split(/\s+/)[0] ?? "",
      open: price(56, 69),
      high: price(69, 82),
      low: price(82, 95),
      close: price(108, 121),
      trades: Number(raw.slice(147, 152)),
      volume: Number(raw.slice(170, 188)) / 100,
      isin: raw.slice(230, 242).trim(),
    });
  }
  return rows;
}

/** Especificação de ação ordinária, preferencial (qualquer classe) ou unit. Exclui índices ("IBO/") etc. */
export function isShareSpec(especi: string): boolean {
  return /^(ON|PN[A-Z]?|UNT)$/.test(especi.toUpperCase());
}

/** Código de emissor (4 letras) a partir do ticker. */
export function issuerCode(ticker: string): string {
  return ticker.slice(0, 4);
}

/**
 * Associa o "typeStock" do histórico de proventos da B3 (ON, PN, PNA, PNB, UNT...) a um ticker do emissor.
 * Regra: especificação igual; se não houver e o tipo for "PN*" com um único papel preferencial, usa esse.
 */
export function matchTypeStock(
  typeStock: string,
  assets: { ticker: string; especi: string }[],
): string | null {
  const t = typeStock.trim().toUpperCase();
  const exact = assets.filter((a) => a.especi.toUpperCase() === t);
  if (exact.length === 1) return exact[0].ticker;
  if (t.startsWith("PN")) {
    const pns = assets.filter((a) => a.especi.toUpperCase().startsWith("PN"));
    if (pns.length === 1) return pns[0].ticker;
  }
  return null;
}

/**
 * Setor do app a partir da classificação setorial B3 ("Setor / Subsetor / Segmento").
 * Os setores perenes (BESST) têm nomes fixos; o restante usa o subsetor da B3.
 */
export function mapB3Sector(classification: string | null | undefined): string | null {
  if (!classification) return null;
  const [setor, subsetor, segmento] = classification.split("/").map((s) => s.trim());
  const seg = (segmento ?? "").toLowerCase();
  const sub = (subsetor ?? "").toLowerCase();
  const set = (setor ?? "").toLowerCase();
  if (seg.startsWith("energia elétrica")) return "Energia";
  if (seg === "bancos") return "Bancos";
  if (sub.startsWith("previdência e seguros") || seg.includes("segur")) return "Seguros";
  if (seg.startsWith("água e saneamento") || sub.startsWith("água e saneamento")) return "Saneamento";
  if (sub.startsWith("telecomunicações") || set.startsWith("comunicações")) return "Telecom";
  if (seg === "gás") return "Gás";
  if (seg.startsWith("holdings diversificadas")) return "Holdings";
  return subsetor || setor || null;
}
