/** HTTP com timeout, retry exponencial e limite de concorrência. Sem dependências externas. */

export class HttpError extends Error {
  constructor(public status: number, public url: string) {
    super(`HTTP ${status} em ${url}`);
  }
}

export interface FetchOptions {
  timeoutMs?: number;
  retries?: number;
  backoffMs?: number;
  headers?: Record<string, string>;
  /** Status que não devem ser repetidos (ex.: 404 = arquivo inexistente). */
  noRetryStatus?: number[];
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function fetchWithRetry(url: string, opts: FetchOptions = {}): Promise<Response> {
  const { timeoutMs = 30_000, retries = 3, backoffMs = 1_500, headers = {}, noRetryStatus = [404] } = opts;
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": "Mozilla/5.0 (carteira-perene; uso pessoal)", ...headers },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (res.ok) return res;
      if (noRetryStatus.includes(res.status)) throw new HttpError(res.status, url);
      lastErr = new HttpError(res.status, url);
    } catch (e) {
      if (e instanceof HttpError && noRetryStatus.includes(e.status)) throw e;
      lastErr = e;
    }
    if (attempt < retries) await sleep(backoffMs * 2 ** attempt);
  }
  throw lastErr;
}

/** GET + JSON; respostas vazias ou truncadas (comuns na B3) também são repetidas. */
export async function fetchJson<T = unknown>(url: string, opts: FetchOptions = {}): Promise<T> {
  const retries = opts.retries ?? 3;
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const res = await fetchWithRetry(url, opts);
    try {
      return JSON.parse(await res.text()) as T;
    } catch (e) {
      lastErr = e;
      if (attempt < retries) await sleep((opts.backoffMs ?? 1_500) * 2 ** attempt);
    }
  }
  throw lastErr;
}

/** Executa `fn` sobre os itens com no máximo `concurrency` em paralelo. */
export async function mapLimit<T, R>(
  items: T[],
  concurrency: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i], i);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
  return results;
}
