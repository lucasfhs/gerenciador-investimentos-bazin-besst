/**
 * Importação de operações por CSV. Função pura (roda no navegador para a prévia e no servidor para gravar).
 *
 * Formato (cabeçalho obrigatório, separador ";" ou ","; a ordem das colunas é livre):
 *   data;ticker;operacao;quantidade;preco;taxas;nota
 *   15/03/2024;TAEE11;compra;100;35,20;4,90;corretora X
 * - data: dd/mm/aaaa ou aaaa-mm-dd
 * - operacao: compra | venda (C/V também valem). Opcional: sem a coluna, tudo é compra.
 * - quantidade, preco, taxas: número pt-BR (1.234,56) ou com ponto decimal (1234.56). taxas e nota são opcionais.
 */

export interface CsvTrade {
  line: number;
  date: string; // aaaa-mm-dd
  ticker: string;
  side: "COMPRA" | "VENDA";
  quantity: number;
  price: number;
  fees: number;
  note: string;
}

export interface CsvError {
  line: number;
  message: string;
}

export interface CsvResult {
  trades: CsvTrade[];
  errors: CsvError[];
}

const ALIASES: Record<string, string> = {
  data: "data",
  date: "data",
  "data do pregao": "data",
  ticker: "ticker",
  ativo: "ticker",
  codigo: "ticker",
  papel: "ticker",
  operacao: "operacao",
  tipo: "operacao",
  "c/v": "operacao",
  quantidade: "quantidade",
  qtd: "quantidade",
  qtde: "quantidade",
  preco: "preco",
  "preco unitario": "preco",
  price: "preco",
  taxas: "taxas",
  custos: "taxas",
  fees: "taxas",
  nota: "nota",
  observacao: "nota",
};

const norm = (s: string) =>
  s
    .trim()
    .replace(/^﻿/, "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

/** "1.234,56" -> 1234.56; "1234.56" -> 1234.56; "R$ 10,00" -> 10. */
export function parseLocaleNumber(raw: string): number | null {
  let s = raw.trim().replace(/^R\$\s*/i, "").replace(/\s/g, "");
  if (!s) return null;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ""); // 1.000 = mil
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export function parseDateInput(raw: string): string | null {
  const s = raw.trim();
  let y: number, m: number, d: number;
  let r = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
  if (r) [d, m, y] = [Number(r[1]), Number(r[2]), Number(r[3])];
  else if ((r = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s))) [y, m, d] = [Number(r[1]), Number(r[2]), Number(r[3])];
  else return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return dt.toISOString().slice(0, 10);
}

function splitLine(line: string, sep: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (quoted && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else quoted = !quoted;
    } else if (ch === sep && !quoted) {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  out.push(cur);
  return out;
}

export function parseTradesCsv(text: string, today: string): CsvResult {
  const lines = text.split(/\r?\n/);
  const headerIdx = lines.findIndex((l) => l.trim() !== "");
  if (headerIdx < 0) return { trades: [], errors: [{ line: 0, message: "Arquivo vazio" }] };
  const headerLine = lines[headerIdx];
  const sep = headerLine.split(";").length >= headerLine.split(",").length ? ";" : ",";
  const cols = splitLine(headerLine, sep).map((h) => ALIASES[norm(h)] ?? null);
  const idx = (k: string) => cols.indexOf(k);
  const missing = ["data", "ticker", "quantidade", "preco"].filter((k) => idx(k) < 0);
  if (missing.length) return { trades: [], errors: [{ line: headerIdx + 1, message: `Cabeçalho sem a(s) coluna(s): ${missing.join(", ")}` }] };

  const trades: CsvTrade[] = [];
  const errors: CsvError[] = [];
  for (let i = headerIdx + 1; i < lines.length; i++) {
    if (lines[i].trim() === "") continue;
    const lineNo = i + 1;
    const f = splitLine(lines[i], sep);
    const get = (k: string) => (idx(k) >= 0 ? (f[idx(k)] ?? "").trim() : "");
    const problems: string[] = [];
    const date = parseDateInput(get("data"));
    if (!date) problems.push(`data inválida "${get("data")}"`);
    else if (date > today) problems.push("data no futuro");
    const ticker = get("ticker").toUpperCase().replace(/\.SA$/, "");
    if (!/^[A-Z]{4}\d{1,2}F?$/.test(ticker)) problems.push(`ticker inválido "${get("ticker")}"`);
    const op = norm(get("operacao"));
    let side: "COMPRA" | "VENDA" = "COMPRA";
    if (op === "venda" || op === "v" || op === "sell") side = "VENDA";
    else if (op !== "" && op !== "compra" && op !== "c" && op !== "buy") problems.push(`operação inválida "${get("operacao")}"`);
    const quantity = parseLocaleNumber(get("quantidade"));
    if (quantity === null || !(quantity > 0)) problems.push("quantidade deve ser maior que zero");
    const price = parseLocaleNumber(get("preco"));
    if (price === null || !(price > 0)) problems.push("preço deve ser maior que zero");
    const feesRaw = get("taxas");
    const fees = feesRaw ? parseLocaleNumber(feesRaw) : 0;
    if (fees === null || fees < 0) problems.push("taxas inválidas");
    if (problems.length) {
      errors.push({ line: lineNo, message: problems.join("; ") });
      continue;
    }
    trades.push({ line: lineNo, date: date!, ticker: ticker.replace(/F$/, ""), side, quantity: quantity!, price: price!, fees: fees!, note: get("nota") });
  }
  return { trades, errors };
}
