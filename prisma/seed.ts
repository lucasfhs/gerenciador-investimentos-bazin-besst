/**
 * Seed: perfis de estratégia, carteira perene inicial e radar.
 * Só cria o que não existe: rodar de novo não apaga edições feitas na interface.
 */
import "dotenv/config";
import { prisma } from "../src/lib/db";

const PERENNIAL = ["Bancos", "Energia", "Saneamento", "Seguros"]; // Telecom fica de fora por decisão do usuário

const SECTORS: { sector: string; weight: number; items: [string, string?][] }[] = [
  {
    sector: "Energia",
    weight: 0.35,
    items: [
      ["TAEE11", "Taesa"],
      ["ISAE4", "Isa Energia (ex-ISA CTEEP, TRPL4)"],
      ["CMIG4", "Cemig"],
      ["AXIA3", "Axia (ex-Eletrobras, ELET3)"],
      ["CPFE3", "CPFL"],
      ["EGIE3", "Engie"],
      ["ALUP11", "Alupar"],
      ["CPLE3", "Copel (classes unificadas em CPLE3 no Novo Mercado)"],
    ],
  },
  {
    sector: "Bancos",
    weight: 0.25,
    items: [
      ["ITSA4", "Itaúsa"],
      ["BBDC4", "Bradesco"],
      ["BBAS3", "Banco do Brasil. Payout caiu para 30%: acompanhar."],
      ["SANB11", "Santander. Oferta do controlador pelo free float (troca por BDRs) prevista para o 1º sem/2027: acompanhar risco de deslistagem."],
      ["BRSR6", "Banrisul"],
      ["ABCB4", "ABC Brasil. Conferir fato relevante de 17/09/2026 sobre procedimento arbitral ligado a OPA."],
    ],
  },
  {
    sector: "Seguros",
    weight: 0.25,
    items: [
      ["BBSE3", "BB Seguridade"],
      ["CXSE3", "Caixa Seguridade"],
      ["PSSA3", "Porto Seguro"],
    ],
  },
  {
    sector: "Saneamento",
    weight: 0.15,
    items: [
      ["SAPR4", "Sanepar"],
      ["CSMG3", "Copasa. Privatizada em jun/2026, com Equatorial como investidora de referência."],
      ["SBSP3", "Sabesp. Paga pouco enquanto investe."],
    ],
  },
];

const RADAR: [string, string, string][] = [
  ["VIVT3", "Telecom", "Vivo. Telecom fora dos perenes: risco tecnológico, capex alto, histórico da Oi."],
  ["TIMS3", "Telecom", "TIM. Telecom fora dos perenes: risco tecnológico, capex alto, histórico da Oi."],
  ["KLBN11", "Madeira e Papel", "Klabin"],
  ["UNIP6", "Químicos", "Unipar"],
];

async function main() {
  const base = {
    years: 5,
    excludeExtraordinary: true,
    extraordinaryFactor: 1.5,
    nearThreshold: 0.05,
    perennialSectors: JSON.stringify(PERENNIAL),
  };
  await prisma.strategyProfile.upsert({ where: { name: "Bazin 6%" }, create: { name: "Bazin 6%", active: true, minYield: 0.06, ...base }, update: {} });
  await prisma.strategyProfile.upsert({ where: { name: "Conservador 8%" }, create: { name: "Conservador 8%", active: false, minYield: 0.08, ...base }, update: {} });

  for (const s of SECTORS) {
    await prisma.sectorTarget.upsert({ where: { sector: s.sector }, create: { sector: s.sector, weight: s.weight, splitMode: "EQUAL" }, update: {} });
    for (const [ticker, thesis] of s.items) {
      await prisma.portfolioItem.upsert({ where: { ticker }, create: { ticker, list: "CARTEIRA", sector: s.sector, thesis: thesis ?? "" }, update: {} });
    }
  }
  for (const [ticker, sector, thesis] of RADAR) {
    await prisma.portfolioItem.upsert({ where: { ticker }, create: { ticker, list: "RADAR", sector, thesis }, update: {} });
  }

  // Itaúsa é holding na B3, mas na estratégia conta como banco (correção manual de setor).
  await prisma.company.upsert({
    where: { code: "ITSA" },
    create: { code: "ITSA", name: "ITAUSA S.A.", tradingName: "ITAUSA", source: "Seed", fetchedAt: new Date(), sectorManual: "Bancos" },
    update: {},
  });
  await prisma.company.updateMany({ where: { code: "ITSA", sectorManual: null }, data: { sectorManual: "Bancos" } });

  console.log("seed ok: perfis, carteira perene (20 ações) e radar (4 ações)");
}

main().finally(() => prisma.$disconnect());
