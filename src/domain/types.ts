/** Tipos do domínio. Datas "de calendário" (data-com, pregão) são guardadas como 00:00 UTC do dia em São Paulo. */

export type DividendType = "DIVIDENDO" | "JCP" | "RENDIMENTO" | "RESTITUICAO" | "OUTRO";

/** Tipos que contam como provento para DY e preço-teto (restituição de capital não conta). */
export const INCOME_TYPES: ReadonlySet<DividendType> = new Set(["DIVIDENDO", "JCP", "RENDIMENTO", "OUTRO"]);

export interface DividendEvent {
  type: DividendType;
  comDate: Date;
  paymentDate?: Date | null;
  /** Valor bruto por ação na base de ações da época (sem ajuste). */
  value: number;
  /** null/undefined = decisão automática; true/false = decisão manual. */
  extraordinaryManual?: boolean | null;
}

export interface SplitEvent {
  /** Último dia em que o papel negociou na base antiga ("data-com" do evento). */
  comDate: Date;
  /** Ações novas para cada ação antiga (desdobramento 1:4 = 4; grupamento 10:1 = 0,1). */
  multiplier: number;
}

export interface AdjustedDividend extends DividendEvent {
  /** Valor por ação na base de ações atual. */
  adjustedValue: number;
  extraordinary: boolean;
}

export type Signal = "ABAIXO" | "PERTO" | "ACIMA";
