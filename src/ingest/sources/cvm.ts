/** Download dos ZIPs de DFP/ITR (CVM Dados Abertos) com cache em disco. */
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { unzipSync } from "fflate";
import { fetchWithRetry, HttpError } from "../http";
import { parseCvmCsv, type CvmRow, type StatementSet } from "./cvmParse";

export const CVM_SOURCE = "CVM Dados Abertos";
const BASE = "https://dados.cvm.gov.br/dados/CIA_ABERTA/DOC";
const CACHE_DIR = path.join(process.cwd(), ".cache", "cvm");

async function getZip(doc: "DFP" | "ITR", year: number, maxAgeDays: number): Promise<Uint8Array | null> {
  const name = `${doc.toLowerCase()}_cia_aberta_${year}.zip`;
  const file = path.join(CACHE_DIR, name);
  if (existsSync(file) && Date.now() - statSync(file).mtimeMs < maxAgeDays * 86_400_000) return readFileSync(file);
  try {
    const res = await fetchWithRetry(`${BASE}/${doc}/DADOS/${name}`, { timeoutMs: 300_000 });
    const buf = new Uint8Array(await res.arrayBuffer());
    mkdirSync(CACHE_DIR, { recursive: true });
    writeFileSync(file, buf);
    return buf;
  } catch (e) {
    if (e instanceof HttpError && e.status === 404) return null;
    if (existsSync(file)) return readFileSync(file); // usa o cache antigo se a CVM estiver fora
    throw e;
  }
}

/**
 * Lê DRE, BPA, BPP e DFC (método indireto) consolidados e individuais de um ano.
 * Arquivos do ano corrente/anterior são revalidados a cada 6 dias; os antigos a cada 30.
 */
export async function loadCvmYear(doc: "DFP" | "ITR", year: number, wanted: Set<number>, currentYear: number): Promise<StatementSet | null> {
  const zip = await getZip(doc, year, year >= currentYear - 1 ? 6 : 30);
  if (!zip) return null;
  const prefix = `${doc.toLowerCase()}_cia_aberta_`;
  const names = ["DRE", "BPA", "BPP", "DFC_MI"].flatMap((k) => [`${prefix}${k}_con_${year}.csv`, `${prefix}${k}_ind_${year}.csv`]);
  const files = unzipSync(zip, { filter: (f) => names.includes(f.name) });
  const dec = new TextDecoder("latin1");
  const read = (k: string): CvmRow[] =>
    ["con", "ind"].flatMap((g) => {
      const f = files[`${prefix}${k}_${g}_${year}.csv`];
      return f ? parseCvmCsv(dec.decode(f), wanted) : [];
    });
  return { dre: read("DRE"), bpa: read("BPA"), bpp: read("BPP"), dfc: read("DFC_MI") };
}
