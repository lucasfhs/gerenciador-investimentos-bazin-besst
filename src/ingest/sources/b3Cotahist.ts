/** Download do COTAHIST (B3, cotações históricas oficiais). Arquivos diários existem desde 2014. */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { unzipSync } from "fflate";
import { fetchWithRetry, HttpError } from "../http";
import { parseCotahist, type CotahistRow } from "./b3Parse";

export const COTAHIST_SOURCE = "B3 COTAHIST";
const BASE = "https://bvmf.bmfbovespa.com.br/InstDados/SerHist";
const CACHE_DIR = path.join(process.cwd(), ".cache", "cotahist");

function ddmmyyyy(d: Date): string {
  return `${String(d.getUTCDate()).padStart(2, "0")}${String(d.getUTCMonth() + 1).padStart(2, "0")}${d.getUTCFullYear()}`;
}

/**
 * Baixa e lê o arquivo diário. Retorna null se não houver pregão/arquivo (404).
 * Arquivos com mais de 7 dias ficam em cache em disco (não mudam mais).
 */
export async function fetchCotahistDaily(date: Date, now = new Date()): Promise<CotahistRow[] | null> {
  const name = `COTAHIST_D${ddmmyyyy(date)}.ZIP`;
  const cachePath = path.join(CACHE_DIR, name);
  const cacheable = now.getTime() - date.getTime() > 7 * 86_400_000;
  let zip: Uint8Array;
  if (cacheable && existsSync(cachePath)) {
    zip = readFileSync(cachePath);
  } else {
    try {
      const res = await fetchWithRetry(`${BASE}/${name}`, { timeoutMs: 60_000 });
      zip = new Uint8Array(await res.arrayBuffer());
    } catch (e) {
      if (e instanceof HttpError && e.status === 404) return null;
      throw e;
    }
    if (cacheable) {
      mkdirSync(CACHE_DIR, { recursive: true });
      writeFileSync(cachePath, zip);
    }
  }
  const files = unzipSync(zip);
  const first = Object.values(files)[0];
  if (!first) return null;
  return parseCotahist(new TextDecoder("latin1").decode(first));
}
