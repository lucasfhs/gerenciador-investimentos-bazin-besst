/**
 * Versão demo (deploy público na Vercel): banco só leitura com dados de mercado + carteira do seed;
 * o que o visitante salva fica num cookie do navegador dele. Liga com DEMO_MODE=1.
 * NEXT_PUBLIC_DEMO_MODE é preenchida em next.config.ts para valer também nos componentes de cliente.
 */
export const DEMO_MODE = process.env.NEXT_PUBLIC_DEMO_MODE === "1" || process.env.DEMO_MODE === "1";

export const DEMO_UNAVAILABLE = "Indisponível na versão demo";
/** Nota das operações de exemplo do banco da demo. */
export const DEMO_EXAMPLE_NOTE = "Exemplo da demo";
