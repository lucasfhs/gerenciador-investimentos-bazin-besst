/**
 * Paleta categórica validada com a skill dataviz (ordem fixa, nunca reciclada).
 * Série 1 azul, 2 laranja, 3 água (as três validam em todos os pares). Tons de modo escuro em globals.css. Texto dos gráficos usa `currentColor` (tinta de texto), nunca a cor da série.
 */
export const SERIES = ["var(--series-1)", "var(--series-2)", "var(--series-3)"] as const;
export const AXIS = { fontSize: 13, fill: "var(--muted-foreground)" } as const;
export const GRID = { stroke: "currentColor", strokeOpacity: 0.08 } as const;
export const TOOLTIP_STYLE = {
  fontSize: 14,
  borderRadius: 10,
  border: "1px solid var(--border)",
  background: "var(--popover)",
  color: "var(--popover-foreground)",
} as const;
