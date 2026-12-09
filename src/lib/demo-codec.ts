/** Estado do visitante da demo ↔ cookies: JSON comprimido (deflate) em base64url, dividido em partes. */
import { deflateSync, inflateSync, strFromU8, strToU8 } from "fflate";

/** Limite seguro por cookie (nome + atributos cabem nos 4096 bytes). */
export const DEMO_CHUNK_SIZE = 3800;
export const DEMO_MAX_CHUNKS = 6;
export const DEMO_LIMIT_MESSAGE = "Limite de dados da versão demo atingido: exclua algumas operações ou use Restaurar demo";

export class DemoLimitError extends Error {
  constructor() {
    super(DEMO_LIMIT_MESSAGE);
  }
}

export function encodeDemoState(state: unknown): string[] {
  const packed = Buffer.from(deflateSync(strToU8(JSON.stringify(state)), { level: 9 })).toString("base64url");
  const chunks: string[] = [];
  for (let i = 0; i < packed.length; i += DEMO_CHUNK_SIZE) chunks.push(packed.slice(i, i + DEMO_CHUNK_SIZE));
  if (chunks.length > DEMO_MAX_CHUNKS) throw new DemoLimitError();
  return chunks;
}

/** null quando não há estado ou ele está corrompido (o visitante volta ao padrão da demo). */
export function decodeDemoState<T>(chunks: (string | undefined)[]): T | null {
  const parts: string[] = [];
  for (const c of chunks) {
    if (c === undefined) break;
    parts.push(c);
  }
  if (!parts.length) return null;
  try {
    return JSON.parse(strFromU8(inflateSync(Buffer.from(parts.join(""), "base64url")))) as T;
  } catch {
    return null;
  }
}
