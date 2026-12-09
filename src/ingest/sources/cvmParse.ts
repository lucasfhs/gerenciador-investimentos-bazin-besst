/**
 * Parser dos CSVs de DFP/ITR da CVM (Dados Abertos). Funções puras.
 * As contas são localizadas pela DESCRIÇÃO e pela profundidade do código, porque o plano de contas
 * muda entre empresas comuns, bancos e seguradoras.
 */

export interface CvmRow {
  cdCvm: number;
  statement: "consolidado" | "individual";
  ordem: "ÚLTIMO" | "PENÚLTIMO";
  dtIni: string | null; // aaaa-mm-dd (só DRE/DFC)
  dtFim: string;
  conta: string;
  ds: string;
  value: number; // em R$ (escala aplicada)
}

/** Lê um CSV da CVM (já decodificado de latin1), mantendo só as companhias pedidas. */
export function parseCvmCsv(text: string, wanted: Set<number>): CvmRow[] {
  const lines = text.split(/\r?\n/);
  const header = lines[0].split(";");
  const ix = (name: string) => header.indexOf(name);
  const iCvm = ix("CD_CVM");
  const iGrupo = ix("GRUPO_DFP");
  const iEscala = ix("ESCALA_MOEDA");
  const iOrdem = ix("ORDEM_EXERC");
  const iIni = ix("DT_INI_EXERC");
  const iFim = ix("DT_FIM_EXERC");
  const iConta = ix("CD_CONTA");
  const iDs = ix("DS_CONTA");
  const iVal = ix("VL_CONTA");
  if ([iCvm, iGrupo, iEscala, iOrdem, iFim, iConta, iDs, iVal].some((i) => i < 0)) {
    throw new Error(`layout CVM inesperado: ${lines[0].slice(0, 200)}`);
  }
  const out: CvmRow[] = [];
  for (let k = 1; k < lines.length; k++) {
    const line = lines[k];
    if (!line) continue;
    const f = line.split(";");
    const cd = Number(f[iCvm]);
    if (!wanted.has(cd)) continue;
    const scale = f[iEscala] === "MIL" ? 1000 : 1;
    const v = Number(f[iVal]);
    if (!Number.isFinite(v)) continue;
    out.push({
      cdCvm: cd,
      statement: f[iGrupo].startsWith("DF Consolidado") ? "consolidado" : "individual",
      ordem: f[iOrdem] === "ÚLTIMO" ? "ÚLTIMO" : "PENÚLTIMO",
      dtIni: iIni >= 0 ? f[iIni] : null,
      dtFim: f[iFim],
      conta: f[iConta],
      ds: f[iDs].trim(),
      value: v * scale,
    });
  }
  return out;
}

const depth = (conta: string) => conta.split(".").length;
const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export interface ExtractedPeriod {
  netIncome: number | null;
  ebit: number | null;
  da: number | null;
  equity: number | null;
  grossDebt: number | null;
  cash: number | null;
  financialFormat: boolean;
}

/**
 * Lucro atribuído aos controladores (ou lucro do período, se não houver a divisão).
 * Algumas companhias preenchem a linha "atribuído à controladora" com zero mesmo tendo lucro:
 * nesse caso vale o total.
 */
export function extractNetIncome(dre: CvmRow[]): number | null {
  const candidates = dre.filter(
    (r) => depth(r.conta) === 2 && /^lucro|^resultado liquido/.test(norm(r.ds)) && /periodo|exercicio/.test(norm(r.ds)),
  );
  // A última conta de nível 2 com "lucro ... do período" é o resultado final.
  const total = candidates.sort((a, b) => b.conta.localeCompare(a.conta, "en", { numeric: true }))[0] ?? null;
  const parent = dre.find(
    (r) => depth(r.conta) === 3 && (!total || r.conta.startsWith(total.conta + ".")) && /atribuido a(os)? socios (da (empresa )?)?controladora/.test(norm(r.ds)),
  );
  if (parent && (parent.value !== 0 || !total || total.value === 0)) return parent.value;
  return total ? total.value : (parent?.value ?? null);
}

export function extractEbit(dre: CvmRow[]): number | null {
  const r = dre.find((x) => depth(x.conta) === 2 && /resultado antes do resultado financeiro e dos tributos/.test(norm(x.ds)));
  return r ? r.value : null;
}

/** Depreciação, amortização e exaustão somadas nos ajustes do fluxo de caixa operacional (6.01.01.xx). */
export function extractDA(dfc: CvmRow[]): number | null {
  const rows = dfc.filter(
    (r) =>
      r.conta.startsWith("6.01.01.") &&
      /deprecia|amortiza|exaust/.test(norm(r.ds)) &&
      !/emprestimo|financiamento|debenture|custo de transacao|juros/.test(norm(r.ds)),
  );
  if (!rows.length) return null;
  return rows.reduce((a, r) => a + Math.abs(r.value), 0);
}

/** PL atribuído aos controladores. */
export function extractEquity(bpp: CvmRow[]): number | null {
  const total = bpp.find((r) => depth(r.conta) === 2 && /^patrimonio liquido/.test(norm(r.ds)));
  if (!total) return null;
  const prefix = total.conta + ".";
  const parent = bpp.find((r) => r.conta.startsWith(prefix) && depth(r.conta) === 3 && /atribuido ao(s)? controlador/.test(norm(r.ds)));
  if (parent && (parent.value !== 0 || total.value === 0)) return parent.value;
  const minority = bpp.find((r) => r.conta.startsWith(prefix) && depth(r.conta) === 3 && /nao controladores/.test(norm(r.ds)));
  return total.value - (minority?.value ?? 0);
}

/** Dívida bruta: empréstimos, financiamentos e debêntures (circulante + não circulante). null se não houver essas linhas. */
export function extractGrossDebt(bpp: CvmRow[]): number | null {
  const rows = bpp.filter((r) => depth(r.conta) === 3 && /^emprestimos e financiamentos/.test(norm(r.ds)) && /^2\.0[12]\./.test(r.conta));
  if (!rows.length) return null;
  return rows.reduce((a, r) => a + r.value, 0);
}

/** Caixa: caixa e equivalentes + aplicações financeiras do ativo circulante. */
export function extractCash(bpa: CvmRow[]): number | null {
  const rows = bpa.filter(
    (r) => depth(r.conta) === 3 && r.conta.startsWith("1.01.") && /^caixa e equivalentes|^aplicacoes financeiras$/.test(norm(r.ds)),
  );
  if (!rows.length) return null;
  return rows.reduce((a, r) => a + r.value, 0);
}

export function isFinancialFormat(dre: CvmRow[]): boolean {
  const first = dre.find((r) => r.conta === "3.01");
  return !!first && /intermediacao financeira|seguradora|seguros|previdencia/.test(norm(first.ds));
}

export interface StatementSet {
  dre: CvmRow[];
  bpa: CvmRow[];
  bpp: CvmRow[];
  dfc: CvmRow[];
}

/** Escolhe consolidado se existir para a companhia; senão individual. */
export function pickStatement(rows: CvmRow[]): CvmRow[] {
  const con = rows.filter((r) => r.statement === "consolidado");
  return con.length ? con : rows.filter((r) => r.statement === "individual");
}

/**
 * Extrai os números de um período. Para DRE/DFC usa as linhas acumuladas no ano
 * (início em 1º de janeiro do ano de `dtFim`), que é como DFP e ITR acumulado vêm.
 */
export function extractPeriod(set: StatementSet, ordem: "ÚLTIMO" | "PENÚLTIMO", dtFim: string): ExtractedPeriod {
  const ytdStart = `${dtFim.slice(0, 4)}-01-01`;
  const flow = (rows: CvmRow[]) => pickStatement(rows.filter((r) => r.ordem === ordem && r.dtFim === dtFim && (r.dtIni === null || r.dtIni === ytdStart)));
  const stock = (rows: CvmRow[]) => pickStatement(rows.filter((r) => r.ordem === ordem && r.dtFim === dtFim));
  const dre = flow(set.dre);
  const dfc = flow(set.dfc);
  const bpp = stock(set.bpp);
  const bpa = stock(set.bpa);
  return {
    netIncome: extractNetIncome(dre),
    ebit: extractEbit(dre),
    da: extractDA(dfc),
    equity: extractEquity(bpp),
    grossDebt: extractGrossDebt(bpp),
    cash: extractCash(bpa),
    financialFormat: isFinancialFormat(dre),
  };
}

/** Datas de fim de período presentes como ÚLTIMO (mais recente primeiro). */
export function latestPeriodEnd(rows: CvmRow[]): string | null {
  let best: string | null = null;
  for (const r of rows) if (r.ordem === "ÚLTIMO" && (best === null || r.dtFim > best)) best = r.dtFim;
  return best;
}

/** Combina fluxo: TTM = anual anterior + acumulado do ano − acumulado do mesmo período do ano anterior. */
export function ttm(annualPrev: number | null, ytd: number | null, ytdPrev: number | null): number | null {
  if (annualPrev === null || ytd === null || ytdPrev === null) return null;
  return annualPrev + ytd - ytdPrev;
}
